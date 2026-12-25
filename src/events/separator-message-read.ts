import { STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS, defineEvent } from 'twenty-sdk/define';

import { MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

export default defineEvent({
  universalIdentifier: MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER,
  name: 'messageRead',
  label: 'On message read',
  description: 'A client read a message sent from a Separator channel (WhatsApp Business API).',
  icon: 'IconChecks',
  schema: {
    type: 'object',
    properties: {
      connectedAccountId: { type: 'string', format: 'connection', label: 'Account' },
      messageId: {
        type: 'record',
        label: 'Message',
        objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.message.universalIdentifier,
      },
      messageThreadId: {
        type: 'record',
        label: 'Conversation',
        objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.messageThread.universalIdentifier,
      },
      messageChannelId: { type: 'string', format: 'uuid', label: 'Channel ID' },
      knot: { type: 'number', label: 'Separator channel ID' },
      readerHandle: { type: 'string', label: 'Reader' },
      readerPersonId: {
        type: 'string',
        label: 'Reader person ID',
        description: 'Left out when the reader matches no Person.',
      },
      readAt: { type: 'string', format: 'date-time', label: 'Read at' },
    },
    required: ['connectedAccountId', 'messageId', 'messageThreadId', 'messageChannelId', 'knot', 'readerHandle', 'readAt'],
  },
});
