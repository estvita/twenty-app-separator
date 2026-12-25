import { defineLogicFunction } from 'twenty-sdk/define';

import { SEND_MESSAGE_ACTION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import {
  type ActionContext,
  findActionChannelOrThrow,
  parseRecipientOrThrow,
  sendAndRecord,
} from 'src/lib/action-channel';

const DEFAULT_SENDER_NAME = 'Workflow';

type SendMessageInput = {
  connectedAccountId?: unknown;
  from?: unknown;
  recipient?: unknown;
  messageText?: unknown;
  senderName?: unknown;
};

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

// Starts a WhatsApp conversation, or writes in the existing one, with any phone number. WhatsApp Business API
// delivers free text only within 24 hours of the client's last message: start a conversation with a template.
export const sendSeparatorMessageAction = async (
  { connectedAccountId, from, recipient, messageText, senderName }: SendMessageInput,
  context: ActionContext,
) => {
  const message = text(messageText);
  if (!message) throw new Error('messageText is required');
  const thread = parseRecipientOrThrow(recipient);
  const target = await findActionChannelOrThrow({
    connectedAccountId: text(connectedAccountId),
    from: text(from),
    context,
  });
  return sendAndRecord({
    target,
    thread,
    request: { text: message },
    shownText: message,
    senderName: text(senderName) || DEFAULT_SENDER_NAME,
  });
};

export default defineLogicFunction({
  universalIdentifier: SEND_MESSAGE_ACTION_UNIVERSAL_IDENTIFIER,
  name: 'separator-send-message-action',
  description: 'Sends a WhatsApp message through Separator to a phone number, starting the conversation when there '
    + 'is none yet. WhatsApp Business API delivers free text only within 24 hours of the client\'s last message.',
  timeoutSeconds: 30,
  toolTriggerSettings: {
    inputSchema: {
      type: 'object',
      properties: {
        recipient: { type: 'string', description: 'Phone number in international format, e.g. +77001234567.' },
        messageText: { type: 'string', description: 'Message text.' },
        from: {
          type: 'string',
          description: 'Number of the WhatsApp channel to send from. Only needed when several are available: the tool then fails and lists them.',
        },
        senderName: { type: 'string', description: `Name shown in Twenty as the sender. Defaults to "${DEFAULT_SENDER_NAME}".` },
      },
      required: ['recipient', 'messageText'],
    },
  },
  workflowActionTriggerSettings: {
    label: 'Send Message',
    icon: 'IconBrandWhatsapp',
    inputSchema: [{
      type: 'object',
      properties: {
        connectedAccountId: { type: 'string', label: 'Send from', format: 'connection' },
        from: { type: 'string', label: 'WhatsApp channel number (when the account has several)' },
        recipient: { type: 'string', label: 'Phone number' },
        messageText: { type: 'string', label: 'Message', multiline: true },
        senderName: { type: 'string', label: `Sender name shown in Twenty (default "${DEFAULT_SENDER_NAME}")` },
      },
    }],
    outputSchema: [{
      type: 'object',
      properties: { externalId: { type: 'string' }, messageId: { type: 'string' }, messageThreadId: { type: 'string' } },
    }],
  },
  handler: sendSeparatorMessageAction,
});
