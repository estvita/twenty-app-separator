import { defineLogicFunction } from 'twenty-sdk/define';
import { listConnections, type RoutePayload } from 'twenty-sdk/logic-function';

import { PERSON_PREFERENCES_UNIVERSAL_IDENTIFIER, PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { isInboxPermissionPending } from 'src/lib/inbox-permission';
import { getSendNotifications, setSendNotifications } from 'src/lib/notification-preferences';
import {
  getContactCreationPolicy,
  isContactCreationPolicy,
  setContactCreationPolicy,
} from 'src/lib/person-preferences';

type PreferencesRequest = { connectedAccountId?: unknown; contactCreationPolicy?: unknown; notificationsEnabled?: unknown };

// The member's own Separator connections, as in Twenty's WhatsApp app: settings of another member's connection are
// never read or written. Without connectedAccountId, or with one that is gone, the first connection is used.
const findOwnConnections = async (userWorkspaceId: string, requestedId: unknown) => {
  const connections = (await listConnections({ providerName: PROVIDER_NAME }))
    .filter((connection) => connection.userWorkspaceId === userWorkspaceId)
    .sort((first, second) => first.name.localeCompare(second.name) || first.id.localeCompare(second.id));
  return {
    connections,
    connection: connections.find(({ id }) => id === requestedId) ?? connections[0],
  };
};

export default defineLogicFunction({
  universalIdentifier: PERSON_PREFERENCES_UNIVERSAL_IDENTIFIER,
  name: 'separator-person-preferences',
  httpRouteTriggerSettings: {
    path: '/separator/person-preferences',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler: async (event: RoutePayload<PreferencesRequest>, context) => {
    if (!context.userWorkspaceId || !context.workspaceMemberId) {
      throw new Error('A signed-in member is required');
    }
    const body = event.body ?? {};
    const { connections, connection } = await findOwnConnections(context.userWorkspaceId, body.connectedAccountId);
    const policy = body.contactCreationPolicy;
    if (policy !== undefined) {
      if (!connection) throw new Error('Add a Separator connection first');
      if (!isContactCreationPolicy(policy)) {
        throw new Error('contactCreationPolicy must be SENT_AND_RECEIVED, SENT or NONE');
      }
      await setContactCreationPolicy(connection.id, policy);
    }
    const notificationsEnabled = body.notificationsEnabled;
    if (notificationsEnabled !== undefined) {
      if (typeof notificationsEnabled !== 'boolean') {
        throw new Error('notificationsEnabled must be a boolean');
      }
      await setSendNotifications(context.workspaceMemberId, notificationsEnabled);
    }
    return {
      connections: connections.map(({ id, name, handle }) => ({ id, name, handle })),
      connectedAccountId: connection?.id ?? null,
      contactCreationPolicy: connection ? await getContactCreationPolicy(connection.id) : null,
      notificationsEnabled: await getSendNotifications(context.workspaceMemberId),
      notificationPermissionPending: await isInboxPermissionPending(),
    };
  },
});
