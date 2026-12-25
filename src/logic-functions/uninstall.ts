import { defineUninstallLogicFunction } from 'twenty-sdk/define';
import { listConnections } from 'twenty-sdk/logic-function';

import { UNINSTALL_UNIVERSAL_IDENTIFIER, PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { disconnectSeparator } from 'src/lib/disconnect-separator';

export default defineUninstallLogicFunction({
  universalIdentifier: UNINSTALL_UNIVERSAL_IDENTIFIER,
  name: 'separator-uninstall',
  timeoutSeconds: 60,
  handler: async () => {
    const connections = await listConnections({ providerName: PROVIDER_NAME });
    for (const connection of connections) {
      if (connection.accessToken) await disconnectSeparator(connection.accessToken);
    }
  },
});
