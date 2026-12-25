import { defineLogicFunction } from 'twenty-sdk/define';
import { listConnections, type RoutePayload } from 'twenty-sdk/logic-function';

import { PHONE_TICKET_UNIVERSAL_IDENTIFIER, PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { callSeparator, SeparatorApiError } from 'src/lib/separator-api';

export type PhoneTicket =
  | { status: 'ok'; url: string; lines: number }
  | { status: 'no_connection' | 'no_lines' | 'invalid_connection' };

type SeparatorTicket = { url: string; lines: number };

// A link to the Separator softphone for the signed-in member, through the member's own connection: the softphone
// rings with the WhatsApp numbers that send their calls to this workspace. Separator learns the member id here, to
// name the member who answered a call in Twenty's call log.
export default defineLogicFunction({
  universalIdentifier: PHONE_TICKET_UNIVERSAL_IDENTIFIER,
  name: 'separator-phone-ticket',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/separator/phone',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler: async (_event: RoutePayload, context): Promise<PhoneTicket> => {
    if (!context.userWorkspaceId || !context.workspaceMemberId) {
      throw new Error('A signed-in member is required');
    }
    const connections = (await listConnections({ providerName: PROVIDER_NAME }))
      .filter((connection) => connection.userWorkspaceId === context.userWorkspaceId)
      .sort((first, second) => first.name.localeCompare(second.name) || first.id.localeCompare(second.id));
    if (!connections.length) return { status: 'no_connection' };
    let refused = false;
    for (const connection of connections) {
      if (!connection.accessToken) {
        refused = true;
        continue;
      }
      try {
        const ticket = await callSeparator<SeparatorTicket>(
          connection.accessToken, '/api/twenty/phone/ticket/', { member_id: context.workspaceMemberId },
        );
        if (ticket.lines > 0) return { status: 'ok', url: ticket.url, lines: ticket.lines };
      } catch (error) {
        if (!(error instanceof SeparatorApiError) || error.status !== 401) throw error;
        refused = true;
      }
    }
    return { status: refused ? 'invalid_connection' : 'no_lines' };
  },
});
