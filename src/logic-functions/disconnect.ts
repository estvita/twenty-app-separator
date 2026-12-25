import { defineLogicFunction } from 'twenty-sdk/define';
import { getConnection } from 'twenty-sdk/logic-function';

import { DISCONNECT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { disconnectSeparator } from 'src/lib/disconnect-separator';

export default defineLogicFunction({
  universalIdentifier: DISCONNECT_UNIVERSAL_IDENTIFIER,
  name: 'separator-disconnect',
  timeoutSeconds: 10,
  handler: async ({ connectedAccountId }: { connectedAccountId: string }) => {
    const connection = await getConnection(connectedAccountId);
    if (connection.accessToken) await disconnectSeparator(connection.accessToken);
  },
});
