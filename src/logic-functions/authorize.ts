import { defineLogicFunction } from 'twenty-sdk/define';
import { type AuthorizeConnectionPayload, type AuthorizeConnectionResult, type LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';
import { getServerRouteUrl } from 'twenty-sdk/utils';

import { AUTHORIZE_UNIVERSAL_IDENTIFIER, RESOLVER_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { separatorUrl } from 'src/lib/separator-url';

export const authorizeSeparator = async (
  { callbackUrl, reconnectingConnection }: AuthorizeConnectionPayload,
  context: LogicFunctionExecutionContext,
): Promise<AuthorizeConnectionResult> => {
  // Twenty issues this token for this workspace only; Separator checks it once against /s/separator/setup.
  const appToken = process.env.TWENTY_APP_APPLICATION_ACCESS_TOKEN ?? process.env.TWENTY_APP_ACCESS_TOKEN;
  if (!appToken) throw new Error('Twenty did not provide an application token');
  const receiver = new URL(getServerRouteUrl(RESOLVER_UNIVERSAL_IDENTIFIER));
  const publicReceiver = new URL(receiver.pathname, new URL(callbackUrl).origin);
  const response = await fetch(`${separatorUrl()}/api/twenty/connect/start/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      callback_url: callbackUrl,
      workspace_id: context.workspaceId,
      ingest_url: publicReceiver.toString(),
      app_token: appToken,
      // Separator keeps the reconnected account (its id is the connection's externalAccountId) and its channels.
      reconnecting_account_id: reconnectingConnection?.externalAccountId ?? null,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Separator connection failed: HTTP ${response.status}`);
  const result = await response.json() as { authorization_url?: string };
  if (!result.authorization_url?.startsWith(`${separatorUrl()}/twenty/connect/`)) {
    throw new Error('Separator returned an invalid connection URL');
  }
  return { authorizationUrl: result.authorization_url };
};

export default defineLogicFunction({
  universalIdentifier: AUTHORIZE_UNIVERSAL_IDENTIFIER,
  name: 'separator-authorize',
  timeoutSeconds: 20,
  handler: authorizeSeparator,
});
