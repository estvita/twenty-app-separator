import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import {
  ingestMessages,
  listConnections,
  listMessageChannels,
} from 'twenty-sdk/logic-function';

import { PROVIDER_NAME, REPLY_ACTION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { getChannelKnot } from 'src/lib/channel-knot';
import { ensureRecipientPerson } from 'src/lib/recipient-person';
import { separatorUrl } from 'src/lib/separator-url';

const DEFAULT_SENDER_NAME = 'AI agent';

type ReplyInput = { messageThreadId?: unknown; messageText?: unknown; senderName?: unknown };

// Replies in an existing Separator conversation from a workflow or an AI agent. Separator does not echo
// messages sent through /api/twenty/send/, so the reply is written into the thread here, signed with
// senderName so the conversation shows who answered.
export const replySeparatorMessage = async ({ messageThreadId, messageText, senderName }: ReplyInput) => {
  const text = typeof messageText === 'string' ? messageText.trim() : '';
  if (typeof messageThreadId !== 'string' || !/^[0-9a-f-]{36}$/i.test(messageThreadId)) {
    throw new Error('messageThreadId must be the conversation ID (or a message ID) from the trigger');
  }
  if (!text) throw new Error('messageText is required');
  const signature = typeof senderName === 'string' && senderName.trim() ? senderName.trim() : DEFAULT_SENDER_NAME;

  const client = new CoreApiClient();
  // Accepts a conversation ID or the ID of a message in it (the event's own ID is the message ID).
  const { messages } = await client.query({
    messages: {
      __args: {
        first: 1,
        filter: { or: [{ messageThreadId: { eq: messageThreadId } }, { id: { eq: messageThreadId } }] },
      },
      edges: { node: { id: true } },
    },
  });
  const messageId = messages?.edges[0]?.node.id;
  if (!messageId) throw new Error('Conversation not found');
  const { messageChannelMessageAssociations } = await client.query({
    messageChannelMessageAssociations: {
      __args: { first: 1, filter: { messageId: { eq: messageId } } },
      edges: { node: { messageChannelId: true, messageThreadExternalId: true } },
    },
  });
  const association = messageChannelMessageAssociations?.edges[0]?.node;
  const threadExternalId = association?.messageThreadExternalId;
  if (!association?.messageChannelId || !threadExternalId) throw new Error('Conversation has no Separator channel');

  const channel = (await listMessageChannels()).find(({ id }) => id === association.messageChannelId);
  const knot = await getChannelKnot(association.messageChannelId);
  if (!channel || !knot) throw new Error('Conversation does not belong to a Separator channel');
  const connection = (await listConnections({ providerName: PROVIDER_NAME }))
    .find(({ id }) => id === channel.connectedAccountId);
  if (!connection?.accessToken) throw new Error('Separator connection is missing');

  const response = await fetch(`${separatorUrl()}/api/twenty/send/`, {
    method: 'POST',
    headers: { authorization: `Bearer ${connection.accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ knot, thread: threadExternalId, text, files: [], idempotency_key: crypto.randomUUID() }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Separator send failed: HTTP ${response.status}`);
  const result = await response.json() as { external_id?: unknown };
  if (typeof result.external_id !== 'string' || !result.external_id) {
    throw new Error('Separator did not return an external message ID');
  }

  // Before the reply is written, so Twenty links it, and the conversation's earlier messages, to the new contact.
  await ensureRecipientPerson({ channel, threadExternalId });
  const [ingested] = await ingestMessages({
    messageChannelId: channel.id,
    messages: [{
      externalId: result.external_id,
      threadExternalId,
      text,
      receivedAt: new Date(),
      participants: [
        { role: 'FROM', handle: channel.handle, displayName: signature },
        { role: 'TO', handle: threadExternalId },
      ],
    }],
  });
  return { externalId: result.external_id, messageId: ingested?.messageId ?? null };
};

export default defineLogicFunction({
  universalIdentifier: REPLY_ACTION_UNIVERSAL_IDENTIFIER,
  name: 'separator-reply',
  description: 'Replies to the client in a Separator conversation (WhatsApp, Telegram and other Separator channels).',
  timeoutSeconds: 30,
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        messageThreadId: { type: 'string', description: 'ID of the conversation (message thread) to reply in, or of a message in it.' },
        messageText: { type: 'string', description: 'Reply text sent to the client.' },
        senderName: { type: 'string', description: `Name shown in Twenty as the sender. Defaults to "${DEFAULT_SENDER_NAME}".` },
      },
      required: ['messageThreadId', 'messageText'],
    },
  },
  workflowActionTriggerSettings: {
    label: 'Reply in Separator conversation',
    icon: 'IconMessage',
    inputSchema: [{
      type: 'object',
      properties: {
        messageThreadId: { type: 'string', label: 'Conversation ID' },
        messageText: { type: 'string', label: 'Message', multiline: true },
        senderName: { type: 'string', label: `Sender name shown in Twenty (default "${DEFAULT_SENDER_NAME}")` },
      },
    }],
    outputSchema: [{ type: 'object', properties: { externalId: { type: 'string' }, messageId: { type: 'string' } } }],
  },
  handler: replySeparatorMessage,
});
