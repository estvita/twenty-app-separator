import { defineMessagingProvider } from 'twenty-sdk/define';

import {
  CONNECTION_PROVIDER_UNIVERSAL_IDENTIFIER,
  MARK_THREAD_AS_READ_UNIVERSAL_IDENTIFIER,
  MESSAGING_PROVIDER_UNIVERSAL_IDENTIFIER,
  PROVIDER_NAME,
  SEND_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineMessagingProvider({
  universalIdentifier: MESSAGING_PROVIDER_UNIVERSAL_IDENTIFIER,
  name: PROVIDER_NAME,
  displayName: 'Separator messages',
  connectionProviderUniversalIdentifier: CONNECTION_PROVIDER_UNIVERSAL_IDENTIFIER,
  sendMessageLogicFunctionUniversalIdentifier: SEND_UNIVERSAL_IDENTIFIER,
  markThreadAsReadLogicFunctionUniversalIdentifier: MARK_THREAD_AS_READ_UNIVERSAL_IDENTIFIER,
  conversationStyle: 'chat',
});
