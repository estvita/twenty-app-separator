import { defineConnectionProvider } from 'twenty-sdk/define';

import {
  AUTHORIZE_UNIVERSAL_IDENTIFIER,
  CALLBACK_UNIVERSAL_IDENTIFIER,
  CHECK_CONNECTION_UNIVERSAL_IDENTIFIER,
  CONNECTION_PROVIDER_UNIVERSAL_IDENTIFIER,
  DISCONNECT_UNIVERSAL_IDENTIFIER,
  ON_CONNECT_UNIVERSAL_IDENTIFIER,
  PROVIDER_NAME,
} from 'src/constants/universal-identifiers';

export default defineConnectionProvider({
  universalIdentifier: CONNECTION_PROVIDER_UNIVERSAL_IDENTIFIER,
  name: PROVIDER_NAME,
  displayName: 'separator.biz',
  type: 'custom',
  scope: 'USER',
  custom: {
    authorizeLogicFunctionUniversalIdentifier: AUTHORIZE_UNIVERSAL_IDENTIFIER,
    callbackLogicFunctionUniversalIdentifier: CALLBACK_UNIVERSAL_IDENTIFIER,
  },
  onConnectLogicFunctionUniversalIdentifier: ON_CONNECT_UNIVERSAL_IDENTIFIER,
  onDisconnectLogicFunctionUniversalIdentifier: DISCONNECT_UNIVERSAL_IDENTIFIER,
  checkConnectionLogicFunctionUniversalIdentifier: CHECK_CONNECTION_UNIVERSAL_IDENTIFIER,
});
