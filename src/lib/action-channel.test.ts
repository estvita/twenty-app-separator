import { beforeEach, describe, expect, it, vi } from 'vitest';

const { listConnections, listMessageChannels, getChannelKnot } = vi.hoisted(() => ({
  listConnections: vi.fn(), listMessageChannels: vi.fn(), getChannelKnot: vi.fn(),
}));

vi.mock('twenty-sdk/logic-function', async (original) => ({ ...await original(), listConnections, listMessageChannels }));
vi.mock('src/lib/channel-knot', () => ({ getChannelKnot }));

import { findActionChannelOrThrow, parseRecipientOrThrow } from 'src/lib/action-channel';
import { PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER } from 'src/lib/person-handle-field';

const own = { id: 'c1', scope: 'USER', userWorkspaceId: 'uw1', accessToken: 'token', authFailedAt: null };
const foreign = { ...own, id: 'c2', userWorkspaceId: 'uw2' };
const phoneChannel = (id: string, handle: string) => ({
  id, handle, displayName: handle, isSyncEnabled: true,
  participantHandleFieldUniversalIdentifier: PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER,
});
const telegram = { ...phoneChannel('tg', 'separator:9'), participantHandleFieldUniversalIdentifier: 'telegram' };

describe('action channel', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    listConnections.mockResolvedValue([own, foreign]);
    getChannelKnot.mockResolvedValue('7');
  });

  it('takes the only WhatsApp channel of the member\'s own account', async () => {
    listMessageChannels.mockResolvedValue([phoneChannel('w1', '+77000000001'), telegram]);
    const result = await findActionChannelOrThrow({ connectedAccountId: '', from: '', context: { userWorkspaceId: 'uw1' } });
    expect(result).toMatchObject({ channel: { id: 'w1' }, knot: '7', connection: { id: 'c1' } });
  });

  it('picks a channel by number and lists the channels when it is ambiguous', async () => {
    listMessageChannels.mockResolvedValue([phoneChannel('w1', '+77000000001'), phoneChannel('w2', '+77000000002')]);
    const context = { userWorkspaceId: 'uw1' };
    await expect(findActionChannelOrThrow({ connectedAccountId: 'c1', from: '', context })).rejects.toThrow('+77000000002');
    const result = await findActionChannelOrThrow({ connectedAccountId: 'c1', from: '7 700 000 00 02', context });
    expect(result.channel.id).toBe('w2');
  });

  it('never sends from another member\'s personal account', async () => {
    await expect(findActionChannelOrThrow({ connectedAccountId: 'c2', from: '', context: { userWorkspaceId: 'uw1' } }))
      .rejects.toThrow('unavailable');
  });

  it('accepts only phone numbers as recipients', () => {
    expect(parseRecipientOrThrow('+7 (700) 123-45-67')).toBe('77001234567');
    expect(() => parseRecipientOrThrow('@jane')).toThrow();
  });
});
