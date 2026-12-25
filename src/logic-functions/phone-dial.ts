import { defineLogicFunction } from 'twenty-sdk/define';
import { listConnections, type RoutePayload } from 'twenty-sdk/logic-function';

import { PHONE_DIAL_UNIVERSAL_IDENTIFIER, PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { callSeparator, SeparatorApiError } from 'src/lib/separator-api';

export type PhoneDial = { status: 'sent' | 'offline' | 'no_connection' | 'invalid_connection' };

type DialRequest = { to?: string };

// The member clicked a number in Twenty: Separator asks the member's open softphone to call it over WhatsApp.
// The softphone link comes from the first connection with numbers (phone-ticket), so each connection is tried in
// the same order until one has an open softphone.
export default defineLogicFunction({
  universalIdentifier: PHONE_DIAL_UNIVERSAL_IDENTIFIER,
  name: 'separator-phone-dial',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/separator/dial',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler: async (event: RoutePayload<DialRequest>, context): Promise<PhoneDial> => {
    if (!context.userWorkspaceId) throw new Error('A signed-in member is required');
    const to = String(event.body?.to ?? '').replace(/\D/g, '');
    if (to.length < 5 || to.length > 20) throw new Error('Invalid phone number');
    const connections = (await listConnections({ providerName: PROVIDER_NAME }))
      .filter((connection) => connection.userWorkspaceId === context.userWorkspaceId)
      .sort((first, second) => first.name.localeCompare(second.name) || first.id.localeCompare(second.id));
    if (!connections.length) return { status: 'no_connection' };
    let refused = 0;
    for (const connection of connections) {
      if (!connection.accessToken) {
        refused += 1;
        continue;
      }
      try {
        const result = await callSeparator<{ status: 'sent' | 'offline' }>(
          connection.accessToken, '/api/twenty/phone/dial/', { to },
        );
        if (result.status === 'sent') return { status: 'sent' };
      } catch (error) {
        if (!(error instanceof SeparatorApiError) || error.status !== 401) throw error;
        refused += 1;
      }
    }
    return { status: refused === connections.length ? 'invalid_connection' : 'offline' };
  },
});
