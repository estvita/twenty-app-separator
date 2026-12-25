import { defineLogicFunction } from 'twenty-sdk/define';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { listMessageChannels, type RoutePayload } from 'twenty-sdk/logic-function';
import { getServerRouteUrl } from 'twenty-sdk/utils';
import {
  INFO_UNIVERSAL_IDENTIFIER,
  RESOLVER_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';
import { separatorUrl } from 'src/lib/separator-url';

export default defineLogicFunction({
  universalIdentifier: INFO_UNIVERSAL_IDENTIFIER,
  name: 'separator-info',
  timeoutSeconds: 30,
  httpRouteTriggerSettings: {
    path: '/separator/setup',
    httpMethod: 'POST',
    isAuthRequired: true,
  },
  handler: async (event: RoutePayload<{ verify?: boolean }>, context) => {
    const { currentWorkspace } = await new MetadataApiClient().query({
      currentWorkspace: { displayName: true },
    });
    return {
      workspaceId: context.workspaceId,
      workspaceName: currentWorkspace.displayName?.trim() ?? '',
      separatorUrl: separatorUrl(),
      routeUrl: getServerRouteUrl(RESOLVER_UNIVERSAL_IDENTIFIER),
      channels: event.body?.verify
        ? []
        : (await listMessageChannels()).map(({ id, displayName, handle }) => ({ id, displayName, handle })),
    };
  },
});
