import { beforeEach, describe, expect, it, vi } from 'vitest';

const { query, mutation } = vi.hoisted(() => ({ query: vi.fn(), mutation: vi.fn() }));

vi.mock('twenty-client-sdk/core', () => ({
  CoreApiClient: class {
    query = query;
    mutation = mutation;
  },
}));

import { personHandleField } from 'src/lib/person-handle-field';
import { findPersonIdsByPhone, resolvePeople } from 'src/lib/people';

const telegram = personHandleField('telegram');
const people = (nodes: object[], totalCount = nodes.length) => ({
  people: { totalCount, edges: nodes.map((node) => ({ node })) },
});

describe('findPersonIdsByPhone', () => {
  beforeEach(() => vi.resetAllMocks());

  it('matches the primary or an additional number with its calling code', async () => {
    query.mockResolvedValue(people([
      { id: 'primary', phones: { primaryPhoneNumber: '7001112233', primaryPhoneCallingCode: '+7' } },
      { id: 'additional', phones: { additionalPhones: [{ number: '7001112233', callingCode: '+7' }] } },
      { id: 'other-country', phones: { primaryPhoneNumber: '7001112233', primaryPhoneCallingCode: '+1' } },
    ]));

    expect(await findPersonIdsByPhone('+77001112233')).toEqual(['primary', 'additional']);
  });
});

describe('resolvePeople', () => {
  beforeEach(() => vi.resetAllMocks());

  it('links a known phone and creates nobody when contact creation is off', async () => {
    query.mockResolvedValue(people([]));

    const result = await resolvePeople({
      counterparts: [{ handle: '+77001112233', name: 'Client', isDirectChat: true }],
      field: undefined,
      createMissing: () => false,
    });

    expect(result.size).toBe(0);
    expect(mutation).not.toHaveBeenCalled();
  });

  it('creates a missing phone client once, with an id computed from the number', async () => {
    query.mockResolvedValue(people([]));
    mutation.mockImplementation(async ({ createPerson }) => ({ createPerson: { id: createPerson.__args.data.id } }));

    const first = await resolvePeople({
      counterparts: [
        { handle: '+77001112233', name: 'Aliya Nur', isDirectChat: true },
        { handle: '+77001112233', name: 'Aliya Nur', isDirectChat: true },
      ],
      field: undefined,
      createMissing: () => true,
    });
    const second = await resolvePeople({
      counterparts: [{ handle: '+77001112233', isDirectChat: true }],
      field: undefined,
      createMissing: () => true,
    });

    expect(mutation).toHaveBeenCalledTimes(2);
    expect(mutation.mock.calls[0][0].createPerson.__args.data).toMatchObject({
      name: { firstName: 'Aliya', lastName: 'Nur' },
      phones: { primaryPhoneNumber: '7001112233', primaryPhoneCallingCode: '+7' },
    });
    expect(first.get('+77001112233')).toBe(second.get('+77001112233'));
  });

  it('reuses the person another push created meanwhile', async () => {
    query.mockResolvedValueOnce(people([]))
      .mockResolvedValueOnce(people([{ id: 'created-meanwhile', phones: { primaryPhoneNumber: '7001112233', primaryPhoneCallingCode: '+7' } }]));
    mutation.mockRejectedValue(new Error('duplicate key value violates unique constraint "person_pkey"'));

    const result = await resolvePeople({
      counterparts: [{ handle: '+77001112233', isDirectChat: true }],
      field: undefined,
      createMissing: () => true,
    });

    expect(result.get('+77001112233')).toBe('created-meanwhile');
  });

  it('matches a Telegram client by its id field', async () => {
    query.mockResolvedValue(people([{ id: 'by-id' }]));

    const result = await resolvePeople({
      counterparts: [{ handle: '123456', name: 'Aliya Nur', isDirectChat: true }],
      field: telegram,
      createMissing: () => true,
    });

    expect(query.mock.calls[0][0].people.__args.filter).toEqual({ separatorTelegramId: { eq: '123456' } });
    expect(result.get('123456')).toBe('by-id');
    expect(mutation).not.toHaveBeenCalled();
  });

  it('matches a direct-chat Telegram client by a unique full name and saves the id on the person', async () => {
    query.mockResolvedValueOnce(people([]))
      .mockResolvedValueOnce(people([
        { id: 'aliya', name: { firstName: 'Aliya', lastName: 'Nur' } },
        { id: 'aliyar', name: { firstName: 'Aliyar', lastName: 'Nur' } },
      ]));
    mutation.mockResolvedValue({ updatePerson: { id: 'aliya' } });

    const result = await resolvePeople({
      counterparts: [{ handle: '123456', name: 'Áliya  Nur', isDirectChat: true }],
      field: telegram,
      createMissing: () => false,
    });

    expect(result.get('123456')).toBe('aliya');
    expect(mutation.mock.calls[0][0].updatePerson.__args).toEqual({ id: 'aliya', data: { separatorTelegramId: '123456' } });
  });

  it('never matches by name a homonym, a person with another id or a group member', async () => {
    const cases = [
      { nodes: [{ id: 'a', name: { firstName: 'Aliya', lastName: 'Nur' } }, { id: 'b', name: { firstName: 'Aliya', lastName: 'Nur' } }], direct: true },
      { nodes: [{ id: 'a', name: { firstName: 'Aliya', lastName: 'Nur' }, separatorTelegramId: '999' }], direct: true },
      { nodes: [{ id: 'a', name: { firstName: 'Aliya', lastName: 'Nur' } }], direct: false },
    ];
    for (const { nodes, direct } of cases) {
      vi.resetAllMocks();
      query.mockResolvedValueOnce(people([])).mockResolvedValueOnce(people(nodes));

      const result = await resolvePeople({
        counterparts: [{ handle: '123456', name: 'Aliya Nur', isDirectChat: direct }],
        field: telegram,
        createMissing: () => false,
      });

      expect(result.size).toBe(0);
      expect(mutation).not.toHaveBeenCalled();
    }
  });
});
