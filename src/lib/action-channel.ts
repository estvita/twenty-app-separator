import {
  type AppConnection,
  type AppMessageChannel,
  findConnectionForRequest,
  ingestMessages,
  listConnections,
  listMessageChannels,
  type LogicFunctionExecutionContext,
} from 'twenty-sdk/logic-function';

import { PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { getChannelKnot } from 'src/lib/channel-knot';
import { PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER } from 'src/lib/person-handle-field';
import { ensureRecipientPerson } from 'src/lib/recipient-person';
import { callSeparator } from 'src/lib/separator-api';

export type ActionContext = Pick<LogicFunctionExecutionContext, 'userWorkspaceId'>;

export type ActionChannel = { connection: AppConnection & { accessToken: string }; channel: AppMessageChannel; knot: string };

const digits = (value: string) => value.replace(/\D/g, '');

const describe = (channels: AppMessageChannel[]) =>
  channels.map(({ handle, displayName }) => (displayName ? `${handle} (${displayName})` : handle)).join(', ');

const findConnectionOrThrow = async (connectedAccountId: string, context: ActionContext) => {
  const connections = (await listConnections({ providerName: PROVIDER_NAME }))
    .filter(({ authFailedAt }) => !authFailedAt);
  if (connectedAccountId) {
    const connection = findConnectionForRequest(connections.filter(({ id }) => id === connectedAccountId), context);
    if (!connection) {
      throw new Error('This Separator account is unavailable to this run: a personal connection works only in a '
        + 'workflow that runs as its owner.');
    }
    return connection;
  }
  const available = connections.filter((connection) => findConnectionForRequest([connection], context));
  if (available.length !== 1) {
    throw new Error(available.length
      ? 'Several Separator accounts are available to this run: choose one in "Send from".'
      : 'No Separator account is available to this run. Connect one in Settings → Accounts.');
  }
  return available[0];
};

// The WhatsApp channel to start a conversation from: the only one of the account, or the one whose number is `from`.
export const findActionChannelOrThrow = async ({
  connectedAccountId,
  from,
  context,
}: {
  connectedAccountId: string;
  from: string;
  context: ActionContext;
}): Promise<ActionChannel> => {
  const connection = await findConnectionOrThrow(connectedAccountId, context);
  if (!connection.accessToken) throw new Error('This Separator account has no key. Reconnect it.');
  const channels = (await listMessageChannels({ connectedAccountId: connection.id })).filter(
    ({ isSyncEnabled, participantHandleFieldUniversalIdentifier }) =>
      isSyncEnabled && participantHandleFieldUniversalIdentifier === PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER,
  );
  const matching = from
    ? channels.filter(({ handle, displayName }) =>
        (digits(from) && digits(handle) === digits(from)) || displayName === from)
    : channels;
  if (matching.length !== 1) {
    const available = describe(channels) || 'none';
    throw new Error(matching.length
      ? `Several WhatsApp channels are available, so name the one to use in "From": ${available}.`
      : `No WhatsApp channel ${from} is available. Channels: ${available}. A channel appears after its first message.`);
  }
  const channel = matching[0];
  const knot = await getChannelKnot(channel.id);
  if (!knot) throw new Error(`Channel ${channel.handle} is not linked to Separator`);
  return { connection: { ...connection, accessToken: connection.accessToken }, channel, knot };
};

export const parseRecipientOrThrow = (recipient: unknown) => {
  const number = typeof recipient === 'string' ? digits(recipient) : '';
  if (number.length < 8 || number.length > 15) {
    throw new Error('recipient must be a phone number in international format, e.g. +7 700 123 45 67');
  }
  return number;
};

// Sends through Separator, then writes the message into the conversation: Separator does not echo messages sent
// through its API, and the client gets a Person by the connection's contact policy before the message is written.
export const sendAndRecord = async ({
  target: { connection, channel, knot },
  thread,
  request,
  shownText,
  senderName,
}: {
  target: ActionChannel;
  thread: string;
  request: Record<string, unknown>;
  shownText: string;
  senderName: string;
}) => {
  const result = await callSeparator<{ external_id?: unknown }>(connection.accessToken, '/api/twenty/send/', {
    knot,
    thread,
    files: [],
    idempotency_key: crypto.randomUUID(),
    ...request,
  });
  if (typeof result.external_id !== 'string' || !result.external_id) {
    throw new Error('Separator did not return an external message ID');
  }
  await ensureRecipientPerson({ channel, threadExternalId: thread });
  const [ingested] = await ingestMessages({
    messageChannelId: channel.id,
    messages: [{
      externalId: result.external_id,
      threadExternalId: thread,
      text: shownText,
      receivedAt: new Date(),
      participants: [
        { role: 'FROM', handle: channel.handle, displayName: senderName },
        { role: 'TO', handle: `+${thread}` },
      ],
    }],
  });
  return {
    externalId: result.external_id,
    messageId: ingested?.messageId ?? null,
    messageThreadId: ingested?.messageThreadId ?? null,
  };
};
