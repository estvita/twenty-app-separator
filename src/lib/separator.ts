import {
  type AppConnection,
  type AppMessageChannel,
  createMessageChannel,
  listConnections,
  listMessageChannels,
} from 'twenty-sdk/logic-function';

import {
  MESSAGING_PROVIDER_UNIVERSAL_IDENTIFIER,
  PROVIDER_NAME,
} from 'src/constants/universal-identifiers';
import { PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER, type PersonHandleField } from 'src/lib/person-handle-field';


// The push names a connection this workspace does not have (disconnected or reconnected): retrying cannot help.
export class UnknownConnectionError extends Error {}

export const channelHandle = (knot: string | number) => `separator:${knot}`;

export const findConnection = async (authorization?: string): Promise<AppConnection> => {
  const connections = await listConnections({ providerName: PROVIDER_NAME });
  const match = /^Bearer\s+(\S+)$/i.exec(authorization ?? '');
  const found = match
    ? connections.find((connection) => connection.accessToken === match[1])
    : undefined;
  if (!found) {
    throw new UnknownConnectionError(`No separator connection matches (connections: ${connections.length})`);
  }
  return found;
};

// Twenty stores a phone-matched channel's own handle as '+' and digits.
export const normalizeHandle = (handle: string, phones: boolean) =>
  phones ? `+${handle.replace(/\D/g, '')}` : handle;

export const findChannel = async (
  connection: AppConnection,
  handle: string,
  phones: boolean,
): Promise<AppMessageChannel | undefined> => {
  const wanted = normalizeHandle(handle, phones);
  return (await listMessageChannels({ connectedAccountId: connection.id })).find((channel) => channel.handle === wanted);
};

export const findOrCreateChannel = async ({
  connection,
  handle,
  name,
  phones,
  field,
}: {
  connection: AppConnection;
  handle: string;
  name: string;
  phones: boolean;
  field?: PersonHandleField;
}): Promise<{ channel: AppMessageChannel; created: boolean }> => {
  const existing = await findChannel(connection, handle, phones);
  if (existing) {
    return { channel: existing, created: false };
  }
  const channel = await createMessageChannel({
    connectedAccountId: connection.id,
    handle,
    displayName: name,
    visibility: 'SHARE_EVERYTHING',
    // Twenty matches later participants on this Person field by itself; it cannot change after creation.
    participantHandleFieldUniversalIdentifier: phones
      ? PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER
      : field?.universalIdentifier,
    messagingProvider: { universalIdentifier: MESSAGING_PROVIDER_UNIVERSAL_IDENTIFIER },
  });
  return { channel, created: true };
};
