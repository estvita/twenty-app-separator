import {
  emitEvent,
  type IngestedMessage,
  type IngestMessage,
  type IngestMessageAttachment,
  ingestMessages,
  uploadMessageAttachment,
} from 'twenty-sdk/logic-function';

import {
  MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER,
  MESSAGE_RECEIVED_EVENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { logEndedCall, notifyRingingCall, type PushCall } from 'src/lib/calls';
import { bindChannelToKnot } from 'src/lib/channel-knot';
import { deleteChannelMessages, findChannelMessage } from 'src/lib/channel-messages';
import { notifyIncomingMessage } from 'src/lib/inbox-notifications';
import { isInboxPermissionPending } from 'src/lib/inbox-permission';
import { getSendNotifications } from 'src/lib/notification-preferences';
import { findPersonIdsByHandleField, findPersonIdsByPhone, resolvePeople } from 'src/lib/people';
import { personHandleField, type PersonHandleField } from 'src/lib/person-handle-field';
import { getContactCreationPolicy, isContactCreationAllowed } from 'src/lib/person-preferences';
import { channelHandle, findChannel, findConnection, findOrCreateChannel, normalizeHandle } from 'src/lib/separator';

const INGEST_BATCH_SIZE = 100;

export type PushMessage = {
  external_id: string;
  thread: string;
  text: string;
  subject?: string;
  received_at?: string;
  outgoing?: boolean;
  from: { handle: string; name?: string };
  attachments?: { url: string; name: string }[];
};

// What happened to messages already in Twenty: the client read an operator message, or deleted messages.
export type PushEvent =
  | { type: 'read'; thread: string; external_id: string; at?: string }
  | { type: 'deleted'; thread: string; external_ids: string[]; at?: string };

// Download each file separator points to and store it in Twenty for the message. A file separator no longer
// serves (4xx) is left out so the message still arrives; other failures retry the whole push.
const uploadAttachments = async (
  attachments: PushMessage['attachments'] = [],
): Promise<IngestMessageAttachment[]> =>
  (await Promise.all(
    attachments.map(async ({ url, name }) => {
      const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
      if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
        console.warn(`Attachment skipped: HTTP ${response.status} ${url}`);
        return null;
      }
      if (!response.ok) {
        throw new Error(`Attachment download failed: ${response.status} ${url}`);
      }
      const content = new Uint8Array(await response.arrayBuffer());
      return uploadMessageAttachment({ filename: name, content });
    }),
  )).filter((file): file is IngestMessageAttachment => file !== null);

export type IngestPayload = {
  authorization?: string;
  body: {
    knot: string | number;
    // The channel's own E.164 number for phone channels (WABA, WhatsApp); defaults to separator:<knot>.
    handle?: string;
    name: string;
    phones?: boolean;
    // Separator channel type (waba, waweb, telegram, olx): picks the Person field clients are matched on.
    service?: string;
    messages: PushMessage[];
    events?: PushEvent[];
    // WhatsApp calls of the Separator softphone; a push with calls carries no messages.
    calls?: PushCall[];
  };
};

const runCalls = async (calls: PushCall[], connection: Awaited<ReturnType<typeof findConnection>>) => {
  const results = [];
  for (const call of calls) {
    results.push(call.type === 'ringing' ? await notifyRingingCall(call) : await logEndedCall(call, connection));
  }
  return results;
};

const eventId = async (name: string, parts: string[]) => {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('.'))));
  return `separator-${name}.${[...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
};

const findPersonId = async (handle: string, phones: boolean, field?: PersonHandleField) => {
  const [personId] = phones
    ? await findPersonIdsByPhone(handle)
    : field ? await findPersonIdsByHandleField(field, handle) : [];
  return personId;
};

// Find or lazily create the knot's channel, then write the messages into it.
// An outgoing message is sent from the channel handle, so Twenty marks it OUTGOING.
export const runIngest = async ({ authorization, body }: IngestPayload) => {
  const connection = await findConnection(authorization);
  const phones = body.phones ?? true;
  const handle = normalizeHandle(body.handle ?? channelHandle(body.knot), phones);
  const field = phones ? undefined : personHandleField(body.service);
  const calls = body.calls?.length ? await runCalls(body.calls, connection) : [];
  if (!body.messages.length) {
    // Only events: they concern messages already written, so a channel that does not exist has nothing to update.
    const channel = await findChannel(connection, handle, phones);
    if (channel) await applyEvents({ events: body.events ?? [], channel, connectionId: connection.id, body, phones, field });
    return { channel, created: false, ingested: [], uploaded: [], calls };
  }
  const { channel, created } = await findOrCreateChannel({
    connection,
    handle,
    name: body.name,
    phones,
    field,
  });
  await bindChannelToKnot(channel.id, body.knot);
  const files = await Promise.all(body.messages.map((message) => uploadAttachments(message.attachments)));
  const messages: IngestMessage[] = body.messages.map((message, index) => ({
    externalId: message.external_id,
    attachments: files[index].length ? files[index] : undefined,
    threadExternalId: message.thread,
    subject: message.subject?.trim() || message.from.handle,
    text: message.text,
    receivedAt: message.received_at ? new Date(message.received_at) : new Date(),
    participants: message.outgoing
      ? [
          { role: 'FROM', handle, displayName: body.name },
          { role: 'TO', handle: message.thread },
        ]
      : [
          { role: 'FROM', handle: message.from.handle, displayName: message.from.name },
          { role: 'TO', handle, displayName: body.name },
        ],
  }));
  // Clients are matched to People before the messages are written, so each message is written once with them.
  const clientHandle = (message: PushMessage) =>
    normalizeHandle(message.outgoing ? message.thread : message.from.handle, phones);
  // A client writes a direct chat under the chat's own id; any other writer is a member of a group.
  const isGroupChat = (message: PushMessage) =>
    normalizeHandle(message.thread, phones) !== normalizeHandle(message.from.handle, phones);
  const policy = await getContactCreationPolicy(connection.id);
  const sentTo = new Set(body.messages.filter((message) => message.outgoing).map(clientHandle));
  const personIdByHandle = await resolvePeople({
    counterparts: body.messages.map((message) => ({
      handle: clientHandle(message),
      name: message.outgoing ? undefined : message.from.name,
      // A name identifies only the other person of a direct chat, never a member of a group.
      isDirectChat: message.outgoing || !isGroupChat(message),
    })),
    field,
    // SENT: only clients this push carries a message to (a reply from Twenty creates the contact in send).
    createMissing: ({ handle: client }) => isContactCreationAllowed(policy, sentTo.has(client)),
  });
  const linked = messages.map((message, index) => {
    const handleOfClient = clientHandle(body.messages[index]);
    const personId = personIdByHandle.get(handleOfClient);
    return personId
      ? {
          ...message,
          participants: message.participants.map((participant) =>
            normalizeHandle(participant.handle, phones) === handleOfClient ? { ...participant, personId } : participant),
        }
      : message;
  });
  const ingested: IngestedMessage[] = [];
  for (let start = 0; start < linked.length; start += INGEST_BATCH_SIZE) {
    ingested.push(...await ingestMessages({
      messageChannelId: channel.id,
      messages: linked.slice(start, start + INGEST_BATCH_SIZE),
    }));
  }
  // Incoming messages only; a repeated push may ingest a message again, and the stable id runs each workflow once.
  const incoming = new Map(body.messages.map((message, index) => [message.external_id, { message, index }]));
  const notificationMemberId = connection.workspaceMemberId;
  let notificationsEnabled = false;
  if (notificationMemberId) {
    try {
      notificationsEnabled = await getSendNotifications(notificationMemberId)
        && !await isInboxPermissionPending();
    } catch (error) {
      console.error('Could not load Separator notification preference', error);
    }
  }
  for (const { externalId, messageId, messageThreadId } of ingested) {
    const source = incoming.get(externalId);
    if (!source || source.message.outgoing) continue;
    const senderPersonId = personIdByHandle.get(clientHandle(source.message));
    await emitEvent({
      eventUniversalIdentifier: MESSAGE_RECEIVED_EVENT_UNIVERSAL_IDENTIFIER,
      // The message ID: stable for a repeated push, and a valid input for the reply action's conversation field.
      id: messageId,
      properties: {
        connectedAccountId: connection.id,
        messageId,
        messageThreadId,
        messageChannelId: channel.id,
        knot: body.knot,
        senderHandle: source.message.from.handle,
        ...(source.message.from.name ? { senderName: source.message.from.name } : {}),
        ...(senderPersonId ? { senderPersonId } : {}),
        isGroupChat: isGroupChat(source.message),
        text: source.message.text,
        receivedAt: messages[source.index].receivedAt.toISOString(),
      },
    });
    if (notificationsEnabled && notificationMemberId) {
      try {
        const notification = await notifyIncomingMessage({
          workspaceMemberId: notificationMemberId,
          messageId,
          messageThreadId,
          senderHandle: source.message.from.handle,
        });
        console.info('Separator inbox notification sent', {
          messageId,
          inboxThreadId: notification.threadId,
        });
      } catch (error) {
        console.error('Could not send Separator inbox notification', error);
      }
    }
  }
  await applyEvents({ events: body.events ?? [], channel, connectionId: connection.id, body, phones, field });
  return { channel, created, ingested, uploaded: files, calls };
};

const applyEvents = async ({
  events,
  channel,
  connectionId,
  body,
  phones,
  field,
}: {
  events: PushEvent[];
  channel: { id: string };
  connectionId: string;
  body: IngestPayload['body'];
  phones: boolean;
  field?: PersonHandleField;
}) => {
  for (const event of events) {
    if (event.type === 'deleted') {
      await deleteChannelMessages(channel.id, event.external_ids);
      continue;
    }
    if (event.type !== 'read') continue;
    const message = await findChannelMessage(channel.id, event.external_id);
    // A receipt for a message Twenty does not have, or for a client message, starts nothing.
    if (!message?.isOutgoing) continue;
    const readerHandle = normalizeHandle(event.thread, phones);
    const readerPersonId = await findPersonId(readerHandle, phones, field);
    await emitEvent({
      eventUniversalIdentifier: MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER,
      // A repeated receipt runs each workflow once.
      id: await eventId('message-read', [connectionId, message.messageId, readerHandle]),
      properties: {
        connectedAccountId: connectionId,
        messageId: message.messageId,
        messageThreadId: message.messageThreadId,
        messageChannelId: channel.id,
        knot: Number(body.knot),
        readerHandle,
        ...(readerPersonId ? { readerPersonId } : {}),
        readAt: event.at ?? new Date().toISOString(),
      },
    });
  }
};

