import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getConnection, callSeparator } = vi.hoisted(() => ({ getConnection: vi.fn(), callSeparator: vi.fn() }));

vi.mock('twenty-sdk/logic-function', async (original) => ({ ...await original(), getConnection }));
vi.mock('src/lib/separator-api', async (original) => ({ ...await original(), callSeparator }));

import { checkSeparatorConnection } from 'src/logic-functions/check-connection';
import { SeparatorApiError } from 'src/lib/separator-api';

const check = () => checkSeparatorConnection({
  connectionProviderId: 'p', connectionProviderName: 'separator', connectedAccountId: 'c1',
});

describe('separator-check-connection', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getConnection.mockResolvedValue({ accessToken: 'token' });
  });

  it('is OK with an active connection and live channels', async () => {
    callSeparator.mockResolvedValue({ active: true, knots: 2, expired: [] });
    await expect(check()).resolves.toEqual({ status: 'OK' });
    expect(callSeparator).toHaveBeenCalledWith('token', '/api/twenty/connect/status/', {}, 8000);
  });

  it('asks to reconnect when Separator refuses the key or turned the connection off', async () => {
    callSeparator.mockRejectedValueOnce(new SeparatorApiError(401, 'refused'));
    expect((await check()).status).toBe('ERROR');
    callSeparator.mockResolvedValueOnce({ active: false, knots: 1, expired: [] });
    expect((await check()).status).toBe('ERROR');
  });

  it('warns about expired subscriptions, no channels and an unreachable Separator', async () => {
    callSeparator.mockResolvedValueOnce({ active: true, knots: 1, expired: ['WABA +7700'] });
    expect(await check()).toMatchObject({ status: 'WARNING', description: expect.stringContaining('WABA +7700') });
    callSeparator.mockResolvedValueOnce({ active: true, knots: 0, expired: [] });
    expect((await check()).status).toBe('WARNING');
    callSeparator.mockRejectedValueOnce(new TypeError('fetch failed'));
    expect((await check()).status).toBe('WARNING');
  });
});
