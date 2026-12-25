import { defineLogicFunction } from 'twenty-sdk/define';
import {
  getConnection,
  listMessageChannels,
  type SendAppMessagePayload,
  type SendAppMessageResult,
} from 'twenty-sdk/logic-function';

import { SEND_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { getChannelKnot } from 'src/lib/channel-knot';
import { ensureRecipientPerson } from 'src/lib/recipient-person';
import { separatorUrl } from 'src/lib/separator-url';

export const sendSeparatorMessage = async (payload: SendAppMessagePayload): Promise<SendAppMessageResult> => {
  const knot = await getChannelKnot(payload.messageChannelId);
  if (!knot) throw new Error('Separator knot is not linked to this message channel');

  const connection = await getConnection(payload.connectedAccountId);
  if (connection.id !== payload.connectedAccountId || !connection.accessToken) {
    throw new Error('Separator connection has no API key');
  }

  const response = await fetch(`${separatorUrl()}/api/twenty/send/`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${connection.accessToken}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      knot,
      thread: payload.threadExternalId,
      text: payload.text,
      files: payload.attachments.map(({ filename, contentType, size, downloadUrl }) => ({
        name: filename,
        mime: contentType,
        size,
        link: downloadUrl,
      })),
      idempotency_key: payload.idempotencyKey,
    }),
    signal: AbortSignal.timeout(25000),
  });
  if (!response.ok) throw new Error(`Separator send failed: HTTP ${response.status}`);

  const result = await response.json() as { external_id?: unknown; sent_at?: unknown };
  if (typeof result.external_id !== 'string' || !result.external_id) {
    throw new Error('Separator did not return an external message ID');
  }
  const channel = (await listMessageChannels({ connectedAccountId: payload.connectedAccountId }))
    .find(({ id }) => id === payload.messageChannelId);
  if (channel) {
    await ensureRecipientPerson({ channel, threadExternalId: payload.threadExternalId });
  }
  return {
    externalId: result.external_id,
    sentAt: typeof result.sent_at === 'string' ? result.sent_at : undefined,
  };
};

export default defineLogicFunction({
  universalIdentifier: SEND_UNIVERSAL_IDENTIFIER,
  name: 'separator-send',
  timeoutSeconds: 30,
  handler: sendSeparatorMessage,
});
