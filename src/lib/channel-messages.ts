import { CoreApiClient } from 'twenty-client-sdk/core';

const client = () => new CoreApiClient({ runAs: 'application' });

export type ChannelMessage = { messageId: string; messageThreadId: string; isOutgoing: boolean };

export const findChannelMessage = async (
  messageChannelId: string,
  messageExternalId: string,
): Promise<ChannelMessage | undefined> => {
  const { messageChannelMessageAssociations } = await client().query({
    messageChannelMessageAssociations: {
      __args: {
        first: 1,
        filter: { messageChannelId: { eq: messageChannelId }, messageExternalId: { eq: messageExternalId } },
      },
      edges: { node: { direction: true, messageId: true, message: { messageThreadId: true } } },
    },
  });
  const node = messageChannelMessageAssociations?.edges[0]?.node;
  const messageThreadId = node?.message?.messageThreadId;
  if (!node?.messageId || !messageThreadId) return undefined;
  return { messageId: node.messageId, messageThreadId, isOutgoing: node.direction === 'OUTGOING' };
};

// Separator's id of the client's last message in a conversation: a read receipt names it.
export const findLastIncomingExternalId = async (
  messageChannelId: string,
  threadExternalId: string,
): Promise<string | undefined> => {
  const { messageChannelMessageAssociations } = await client().query({
    messageChannelMessageAssociations: {
      __args: {
        first: 1,
        filter: {
          messageChannelId: { eq: messageChannelId },
          messageThreadExternalId: { eq: threadExternalId },
          direction: { eq: 'INCOMING' },
        },
        orderBy: [{ createdAt: 'DescNullsLast' }],
      },
      edges: { node: { messageExternalId: true } },
    },
  });
  return messageChannelMessageAssociations?.edges[0]?.node.messageExternalId ?? undefined;
};

// Deletes the messages a client deleted; an edited message was written as <id>:<edit time>, so its copies go too.
export const deleteChannelMessages = async (
  messageChannelId: string,
  messageExternalIds: string[],
): Promise<number> => {
  if (!messageExternalIds.length) return 0;
  const { messageChannelMessageAssociations } = await client().query({
    messageChannelMessageAssociations: {
      __args: {
        first: 200,
        filter: {
          messageChannelId: { eq: messageChannelId },
          or: messageExternalIds.flatMap((id) => [
            { messageExternalId: { eq: id } },
            { messageExternalId: { like: `${id}:%` } },
          ]),
        },
      },
      edges: { node: { messageId: true } },
    },
  });
  const messageIds = [...new Set((messageChannelMessageAssociations?.edges ?? [])
    .map(({ node }: { node: { messageId?: string | null } }) => node.messageId)
    .filter((id: string | null | undefined): id is string => typeof id === 'string'))];
  if (!messageIds.length) return 0;
  // Only the messages: channel associations are written by the platform alone.
  await client().mutation({
    deleteMessages: { __args: { filter: { id: { in: messageIds } } }, id: true },
  });
  return messageIds.length;
};
