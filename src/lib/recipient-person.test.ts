import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query, mutation, kvGet } = vi.hoisted(() => ({ query: vi.fn(), mutation: vi.fn(), kvGet: vi.fn() }));

vi.mock('twenty-client-sdk/core', () => ({
  CoreApiClient: class {
    query = query;
    mutation = mutation;
  },
}));
vi.mock('twenty-sdk/logic-function', () => ({ kv: { get: kvGet, set: vi.fn() } }));

import { PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER, personHandleField } from 'src/lib/person-handle-field';
import { isContactCreationAllowed } from 'src/lib/person-preferences';
import { ensureRecipientPerson } from 'src/lib/recipient-person';

const phoneChannel = { id: 'channel', connectedAccountId: 'connection-1', handle: '+77000000000', participantHandleFieldUniversalIdentifier: PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER };
const telegramChannel = {
  id: 'channel', connectedAccountId: 'connection-1', handle: 'separator:5',
  participantHandleFieldUniversalIdentifier: personHandleField('telegram')?.universalIdentifier ?? null,
};
const associations = (ids: string[]) => ({ messageChannelMessageAssociations: { edges: ids.map((messageId) => ({ node: { messageId } })) } });
const participants = (nodes: object[]) => ({ messageParticipants: { edges: nodes.map((node) => ({ node })) } });
const noPeople = { people: { totalCount: 0, edges: [] } };

describe('isContactCreationAllowed', () => {
  it('follows the policy', () => {
    expect(isContactCreationAllowed('SENT_AND_RECEIVED', false)).toBe(true);
    expect(isContactCreationAllowed('SENT', false)).toBe(false);
    expect(isContactCreationAllowed('SENT', true)).toBe(true);
    expect(isContactCreationAllowed('NONE', true)).toBe(false);
  });
});

describe('ensureRecipientPerson', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    kvGet.mockResolvedValue('SENT');
    mutation.mockImplementation(async ({ createPerson }) => ({ createPerson: { id: createPerson.__args.data.id } }));
  });

  it('creates the contact of a client the workspace answers, named as in the conversation', async () => {
    query.mockResolvedValueOnce(associations(['m1']))
      .mockResolvedValueOnce(participants([{ handle: '+77001112233', displayName: 'Aliya Nur', personId: null }]))
      .mockResolvedValue(noPeople);

    await ensureRecipientPerson({ channel: phoneChannel, threadExternalId: '77001112233' });

    expect(kvGet).toHaveBeenCalledWith('contact-creation-policy:connection-1');
    expect(mutation.mock.calls[0][0].createPerson.__args.data).toMatchObject({
      name: { firstName: 'Aliya', lastName: 'Nur' },
      phones: { primaryPhoneNumber: '7001112233' },
    });
  });

  it('uses the thread number when the client has not written yet', async () => {
    query.mockResolvedValueOnce(associations([])).mockResolvedValue(noPeople);

    await ensureRecipientPerson({ channel: phoneChannel, threadExternalId: '77001112233' });

    expect(mutation.mock.calls[0][0].createPerson.__args.data.phones.primaryPhoneNumber).toBe('7001112233');
  });

  it('creates nothing for a policy without SENT, a linked client or a group', async () => {
    kvGet.mockResolvedValueOnce('NONE');
    await ensureRecipientPerson({ channel: phoneChannel, threadExternalId: '77001112233' });

    query.mockResolvedValueOnce(associations(['m1']))
      .mockResolvedValueOnce(participants([{ handle: '+77001112233', personId: 'linked' }]));
    await ensureRecipientPerson({ channel: phoneChannel, threadExternalId: '77001112233' });

    query.mockResolvedValueOnce(associations(['m1', 'm2']))
      .mockResolvedValueOnce(participants([{ handle: '111' }, { handle: '222' }]));
    await ensureRecipientPerson({ channel: telegramChannel, threadExternalId: '-100500' });

    expect(mutation).not.toHaveBeenCalled();
  });

  it('never fails the send', async () => {
    query.mockRejectedValue(new Error('API down'));
    await expect(
      ensureRecipientPerson({ channel: phoneChannel, threadExternalId: '77001112233' }),
    ).resolves.toBeUndefined();
  });
});
