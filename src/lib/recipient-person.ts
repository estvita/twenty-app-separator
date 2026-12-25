import { CoreApiClient } from 'twenty-client-sdk/core';
import { type AppMessageChannel } from 'twenty-sdk/logic-function';

import { type Counterpart, resolvePeople } from 'src/lib/people';
import { PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER, personHandleFieldByIdentifier } from 'src/lib/person-handle-field';
import { getContactCreationPolicy, isContactCreationAllowed } from 'src/lib/person-preferences';
import { normalizeHandle } from 'src/lib/separator';

// The client of a conversation: the one handle other than the channel's own that wrote in it. A phone conversation
// with no client message yet is the client's number itself. A group (several handles) has no single recipient.
const findRecipient = async (
  channel: Pick<AppMessageChannel, 'id' | 'handle'>,
  threadExternalId: string,
  phones: boolean,
): Promise<(Counterpart & { personId?: string }) | undefined> => {
  const client = new CoreApiClient({ runAs: 'application' });
  const { messageChannelMessageAssociations } = await client.query({
    messageChannelMessageAssociations: {
      __args: {
        first: 50,
        filter: { messageChannelId: { eq: channel.id }, messageThreadExternalId: { eq: threadExternalId } },
      },
      edges: { node: { messageId: true } },
    },
  });
  const messageIds = (messageChannelMessageAssociations?.edges ?? [])
    .map(({ node }: { node: { messageId?: string | null } }) => node.messageId)
    .filter((id: string | null | undefined): id is string => typeof id === 'string');
  const writers = new Map<string, { name?: string; personId?: string }>();
  if (messageIds.length) {
    const { messageParticipants } = await client.query({
      messageParticipants: {
        __args: { first: 100, filter: { messageId: { in: messageIds }, role: { eq: 'FROM' } } },
        edges: { node: { handle: true, displayName: true, personId: true } },
      },
    });
    for (const { node } of messageParticipants?.edges ?? []) {
      if (!node.handle || normalizeHandle(node.handle, phones) === normalizeHandle(channel.handle, phones)) continue;
      const handle = normalizeHandle(node.handle, phones);
      const known = writers.get(handle);
      writers.set(handle, {
        name: known?.name || node.displayName || undefined,
        personId: known?.personId || node.personId || undefined,
      });
    }
  }
  if (writers.size > 1) return undefined;
  const [entry] = writers;
  if (entry) return { handle: entry[0], name: entry[1].name, personId: entry[1].personId, isDirectChat: true };
  return phones ? { handle: normalizeHandle(threadExternalId, true), isDirectChat: true } : undefined;
};

// A message sent from Twenty is a message the workspace wrote to the client: with the policy SENT (or
// SENT_AND_RECEIVED) the client gets a Person now, and Twenty links the conversation's earlier messages to it.
// Never fails the send: the message has already gone.
export const ensureRecipientPerson = async ({
  channel,
  threadExternalId,
}: {
  channel: Pick<AppMessageChannel, 'id' | 'handle' | 'connectedAccountId' | 'participantHandleFieldUniversalIdentifier'>;
  threadExternalId: string;
}) => {
  try {
    if (!isContactCreationAllowed(await getContactCreationPolicy(channel.connectedAccountId), true)) return;
    const phones = channel.participantHandleFieldUniversalIdentifier === PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER;
    const field = phones ? undefined : personHandleFieldByIdentifier(channel.participantHandleFieldUniversalIdentifier);
    if (!phones && !field) return;
    const recipient = await findRecipient(channel, threadExternalId, phones);
    if (!recipient || recipient.personId) return;
    await resolvePeople({ counterparts: [recipient], field, createMissing: () => true });
  } catch (error) {
    console.error('Could not create the contact of the message recipient', error);
  }
};
