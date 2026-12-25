import { defineLogicFunction } from 'twenty-sdk/define';
import {
  type CheckConnectionPayload,
  type CheckConnectionResult,
  getConnection,
} from 'twenty-sdk/logic-function';

import { CHECK_CONNECTION_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { callSeparator, SeparatorApiError } from 'src/lib/separator-api';

type SeparatorStatus = { active: boolean; knots: number; expired: string[] };

const RECONNECT = {
  status: 'ERROR',
  title: 'Separator no longer accepts this connection',
  description: 'Reconnect your account to keep receiving messages.',
} as const;

export const checkSeparatorConnection = async ({
  connectedAccountId,
}: CheckConnectionPayload): Promise<CheckConnectionResult> => {
  const { accessToken } = await getConnection(connectedAccountId);
  if (!accessToken) return RECONNECT;

  let status: SeparatorStatus;
  try {
    status = await callSeparator<SeparatorStatus>(accessToken, '/api/twenty/connect/status/', {}, 8000);
  } catch (error) {
    if (error instanceof SeparatorApiError && error.status === 401) return RECONNECT;
    return {
      status: 'WARNING',
      title: 'Separator cannot be reached',
      description: 'New messages may be delayed until Separator is available again.',
    };
  }
  if (!status.active) return RECONNECT;
  if (status.expired.length) {
    return {
      status: 'WARNING',
      title: 'Separator subscription has expired',
      description: `Messages of ${status.expired.join(', ')} are not delivered. Renew the subscription in Separator.`,
    };
  }
  if (!status.knots) {
    return {
      status: 'WARNING',
      title: 'No Separator channels are linked',
      description: 'Link channels to this connection on the Twenty page in Separator.',
    };
  }
  return { status: 'OK' };
};

export default defineLogicFunction({
  universalIdentifier: CHECK_CONNECTION_UNIVERSAL_IDENTIFIER,
  name: 'separator-check-connection',
  description: 'Tells a member when Separator refuses their connection, cannot be reached or a channel subscription expired.',
  timeoutSeconds: 10,
  handler: checkSeparatorConnection,
});
