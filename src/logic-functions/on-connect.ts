import { CoreApiClient } from 'twenty-client-sdk/core';
import { defineLogicFunction } from 'twenty-sdk/define';
import { getConnection } from 'twenty-sdk/logic-function';

import { ON_CONNECT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { separatorUrl } from 'src/lib/separator-url';

// The member's name tells their connection apart from other members' ones on Separator's Twenty page.
const memberName = async (workspaceMemberId: string | null): Promise<string> => {
  if (!workspaceMemberId) return '';
  try {
    const { workspaceMembers } = await new CoreApiClient().query({
      workspaceMembers: {
        __args: { first: 1, filter: { id: { eq: workspaceMemberId } } },
        edges: { node: { name: { firstName: true, lastName: true }, userEmail: true } },
      },
    });
    const member = workspaceMembers?.edges[0]?.node;
    const name = [member?.name?.firstName, member?.name?.lastName].filter(Boolean).join(' ').trim();
    return name || member?.userEmail || '';
  } catch (error) {
    console.error('Could not read the Twenty member name', error);
    return '';
  }
};

export default defineLogicFunction({
  universalIdentifier: ON_CONNECT_UNIVERSAL_IDENTIFIER,
  name: 'separator-on-connect',
  timeoutSeconds: 10,
  handler: async ({ connectedAccountId }: { connectedAccountId: string }) => {
    const connection = await getConnection(connectedAccountId);
    if (!connection.accessToken) throw new Error('Separator connection has no key');
    const response = await fetch(`${separatorUrl()}/api/twenty/connect/activate/`, {
      method: 'POST',
      headers: { authorization: `Bearer ${connection.accessToken}`, 'content-type': 'application/json' },
      body: JSON.stringify({ member_name: await memberName(connection.workspaceMemberId) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Separator activation failed: HTTP ${response.status}`);
  },
});
