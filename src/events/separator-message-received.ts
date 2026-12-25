import { defineEvent } from 'twenty-sdk/define';

import { MESSAGE_RECEIVED_EVENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

export default defineEvent({
  universalIdentifier: MESSAGE_RECEIVED_EVENT_UNIVERSAL_IDENTIFIER,
  name: 'messageReceived',
  label: 'On message received',
  description: 'A Separator channel received a new message from a client. Outgoing messages emit none.',
  icon: 'IconMessage',
  schema: {
    type: 'object',
    properties: {
      connectedAccountId: { type: 'string', format: 'connection', label: 'Account' },
      messageId: { type: 'string', format: 'uuid', label: 'Message ID' },
      messageThreadId: { type: 'string', format: 'uuid', label: 'Conversation ID' },
      messageChannelId: { type: 'string', format: 'uuid', label: 'Channel ID' },
      knot: { type: 'number', label: 'Separator channel ID' },
      senderHandle: { type: 'string', label: 'Sender' },
      senderName: { type: 'string', label: 'Sender name' },
      senderPersonId: {
        type: 'string',
        format: 'uuid',
        label: 'Sender person ID',
        description: 'Left out when the sender matches no Person.',
      },
      isGroupChat: { type: 'boolean', label: 'Group conversation' },
      text: { type: 'string', label: 'Text' },
      receivedAt: { type: 'string', format: 'date-time', label: 'Received at' },
    },
    required: ['connectedAccountId', 'messageId', 'messageThreadId', 'messageChannelId', 'knot', 'senderHandle', 'isGroupChat', 'text', 'receivedAt'],
  },
});
