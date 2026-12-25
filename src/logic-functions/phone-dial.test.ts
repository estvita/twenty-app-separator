import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listConnections, callSeparator } = vi.hoisted(() => ({ listConnections: vi.fn(), callSeparator: vi.fn() }));

vi.mock('twenty-sdk/logic-function', async (original) => ({ ...await original(), listConnections }));
vi.mock('src/lib/separator-api', async (original) => ({ ...await original(), callSeparator }));

import phoneDial from 'src/logic-functions/phone-dial';
import { SeparatorApiError } from 'src/lib/separator-api';

const context = { userWorkspaceId: 'uw1', workspaceMemberId: 'm1' } as never;
const handler = phoneDial.config.handler as Function;
const dial = (to: string) => handler({ body: { to } }, context);
const connection = (id: string, accessToken: string | null = 'token-' + id) =>
  ({ id, name: id, userWorkspaceId: 'uw1', accessToken });

describe('separator-phone-dial', () => {
  beforeEach(() => vi.resetAllMocks());

  it('asks Separator to call from the connection whose softphone is open', async () => {
    listConnections.mockResolvedValue([connection('b'), connection('a'), { ...connection('x'), userWorkspaceId: 'other' }]);
    callSeparator.mockResolvedValueOnce({ status: 'offline' }).mockResolvedValueOnce({ status: 'sent' });
    await expect(dial('+7 701 111-22-33')).resolves.toEqual({ status: 'sent' });
    expect(callSeparator.mock.calls).toEqual([
      ['token-a', '/api/twenty/phone/dial/', { to: '77011112233' }],
      ['token-b', '/api/twenty/phone/dial/', { to: '77011112233' }],
    ]);
  });

  it('reports a closed softphone, a missing or refused connection', async () => {
    listConnections.mockResolvedValue([connection('a')]);
    callSeparator.mockResolvedValue({ status: 'offline' });
    await expect(dial('77011112233')).resolves.toEqual({ status: 'offline' });
    callSeparator.mockRejectedValue(new SeparatorApiError(401, 'refused'));
    await expect(dial('77011112233')).resolves.toEqual({ status: 'invalid_connection' });
    listConnections.mockResolvedValue([]);
    await expect(dial('77011112233')).resolves.toEqual({ status: 'no_connection' });
  });

  it('refuses a malformed number', async () => {
    await expect(dial('12')).rejects.toThrow('Invalid phone number');
  });
});
