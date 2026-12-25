import { defineLogicFunction } from 'twenty-sdk/define';
import { type ConnectionCallbackPayload, type ConnectionCallbackResult, type LogicFunctionExecutionContext } from 'twenty-sdk/logic-function';

import { CALLBACK_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { separatorUrl } from 'src/lib/separator-url';

export const callbackSeparator = async (
  { queryStringParameters }: ConnectionCallbackPayload,
  context: LogicFunctionExecutionContext,
): Promise<ConnectionCallbackResult> => {
  const code = queryStringParameters.code;
  if (typeof code !== 'string' || !code) throw new Error('Separator did not return a connection code');
  const response = await fetch(`${separatorUrl()}/api/twenty/connect/redeem/`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      code,
      workspace_id: context.workspaceId,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Separator connection failed: HTTP ${response.status}`);
  const result = await response.json() as { account_id?: number; access_token?: string; handle?: string };
  if (!result.account_id || !result.access_token || !result.handle) {
    throw new Error('Separator returned incomplete connection credentials');
  }
  return {
    externalAccountId: String(result.account_id),
    handle: result.handle,
    accessToken: result.access_token,
  };
};

export default defineLogicFunction({
  universalIdentifier: CALLBACK_UNIVERSAL_IDENTIFIER,
  name: 'separator-callback',
  timeoutSeconds: 10,
  handler: callbackSeparator,
});
