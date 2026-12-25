import { defineLogicFunction } from 'twenty-sdk/define';
import { getConnection, type MarkAppThreadAsReadPayload } from 'twenty-sdk/logic-function';

import { MARK_THREAD_AS_READ_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { getChannelKnot } from 'src/lib/channel-knot';
import { findLastIncomingExternalId } from 'src/lib/channel-messages';
import { callSeparator } from 'src/lib/separator-api';

// A member opened a conversation: the client sees the read receipt where the channel has one (WhatsApp Business
// API, Telegram Business). Other channels ignore it.
export const markSeparatorThreadAsRead = async ({
  connectedAccountId,
  messageChannelId,
  threadExternalId,
}: MarkAppThreadAsReadPayload) => {
  const knot = await getChannelKnot(messageChannelId);
  if (!knot) return { read: false };
  const { accessToken } = await getConnection(connectedAccountId);
  if (!accessToken) return { read: false };
  const messageId = await findLastIncomingExternalId(messageChannelId, threadExternalId);
  return callSeparator<{ read: boolean }>(accessToken, '/api/twenty/read/', {
    knot,
    thread: threadExternalId,
    ...(messageId ? { message_id: messageId } : {}),
  }, 8000);
};

export default defineLogicFunction({
  universalIdentifier: MARK_THREAD_AS_READ_UNIVERSAL_IDENTIFIER,
  name: 'separator-mark-thread-as-read',
  description: 'Sends the client a read receipt when a member reads a Separator conversation.',
  timeoutSeconds: 10,
  handler: markSeparatorThreadAsRead,
});
