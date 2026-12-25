import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listConnections, kvGet, kvSet } = vi.hoisted(() => ({ listConnections: vi.fn(), kvGet: vi.fn(), kvSet: vi.fn() }));

vi.mock('twenty-sdk/logic-function', () => ({ listConnections, kv: { get: kvGet, set: kvSet } }));
vi.mock('src/lib/inbox-permission', () => ({ isInboxPermissionPending: vi.fn().mockResolvedValue(false) }));

import preferences from 'src/logic-functions/person-preferences';

const handler = preferences.config.handler as Function;
const context = { workspaceId: 'w', userWorkspaceId: 'me', workspaceMemberId: 'member', retryCount: 0, maxRetries: 0 };
const connection = (id: string, userWorkspaceId: string) => ({ id, userWorkspaceId, name: id, handle: 'https://crm.example.com' });

describe('separator-person-preferences', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listConnections.mockResolvedValue([connection('mine-b', 'me'), connection('mine-a', 'me'), connection('theirs', 'other')]);
    kvGet.mockResolvedValue(undefined);
  });

  it('lists only the member’s own connections and defaults to the first one with the policy SENT', async () => {
    const result = await handler({ body: {} }, context);

    expect(result.connections.map(({ id }: { id: string }) => id)).toEqual(['mine-a', 'mine-b']);
    expect(result.connectedAccountId).toBe('mine-a');
    expect(result.contactCreationPolicy).toBe('SENT');
  });

  it('saves the policy of the chosen connection only', async () => {
    await handler({ body: { connectedAccountId: 'mine-b', contactCreationPolicy: 'NONE' } }, context);

    expect(kvSet).toHaveBeenCalledWith('contact-creation-policy:mine-b', 'NONE');
  });

  it('never writes another member’s connection', async () => {
    const result = await handler({ body: { connectedAccountId: 'theirs', contactCreationPolicy: 'NONE' } }, context);

    expect(kvSet).toHaveBeenCalledWith('contact-creation-policy:mine-a', 'NONE');
    expect(kvSet).not.toHaveBeenCalledWith('contact-creation-policy:theirs', expect.anything());
    expect(result.connectedAccountId).toBe('mine-a');
  });

  it('refuses a policy without a connection or with an unknown value', async () => {
    await expect(handler({ body: { contactCreationPolicy: 'ALL' } }, context)).rejects.toThrow('contactCreationPolicy');
    listConnections.mockResolvedValue([]);
    await expect(handler({ body: { contactCreationPolicy: 'NONE' } }, context)).rejects.toThrow('connection first');
  });
});
