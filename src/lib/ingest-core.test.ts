import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  emitEvent: vi.fn(), ingestMessages: vi.fn(), uploadMessageAttachment: vi.fn(),
  findConnection: vi.fn(), findChannel: vi.fn(), findOrCreateChannel: vi.fn(),
  deleteChannelMessages: vi.fn(), findChannelMessage: vi.fn(),
  findPersonIdsByPhone: vi.fn(), findPersonIdsByHandleField: vi.fn(), resolvePeople: vi.fn(),
  bindChannelToKnot: vi.fn(), getContactCreationPolicy: vi.fn(),
}));

vi.mock('twenty-sdk/logic-function', async (original) => ({
  ...await original(),
  emitEvent: mocks.emitEvent, ingestMessages: mocks.ingestMessages, uploadMessageAttachment: mocks.uploadMessageAttachment,
}));
vi.mock('src/lib/separator', async (original) => ({
  ...await original(),
  findConnection: mocks.findConnection, findChannel: mocks.findChannel, findOrCreateChannel: mocks.findOrCreateChannel,
}));
vi.mock('src/lib/channel-messages', () => ({
  deleteChannelMessages: mocks.deleteChannelMessages, findChannelMessage: mocks.findChannelMessage,
}));
vi.mock('src/lib/people', () => ({
  findPersonIdsByPhone: mocks.findPersonIdsByPhone, findPersonIdsByHandleField: mocks.findPersonIdsByHandleField,
  resolvePeople: mocks.resolvePeople,
}));
vi.mock('src/lib/channel-knot', () => ({ bindChannelToKnot: mocks.bindChannelToKnot }));
vi.mock('src/lib/person-preferences', async (original) => ({
  ...await original(), getContactCreationPolicy: mocks.getContactCreationPolicy,
}));
vi.mock('src/lib/notification-preferences', () => ({ getSendNotifications: vi.fn() }));

import { MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';
import { runIngest } from 'src/lib/ingest-core';

const channel = { id: 'ch1', handle: '+77000000001' };
const body = { knot: 7, handle: '+77000000001', name: 'WABA', phones: true, service: 'waba' };

describe('ingest events', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.findConnection.mockResolvedValue({ id: 'c1', workspaceMemberId: null });
    mocks.findChannel.mockResolvedValue(channel);
    mocks.findOrCreateChannel.mockResolvedValue({ channel, created: false });
    mocks.getContactCreationPolicy.mockResolvedValue('SENT');
    mocks.findPersonIdsByPhone.mockResolvedValue(['person-1']);
  });

  it('emits a read event for an outgoing message once per reader', async () => {
    mocks.findChannelMessage.mockResolvedValue({ messageId: 'm1', messageThreadId: 't1', isOutgoing: true });
    await runIngest({ authorization: 'Bearer x', body: { ...body, messages: [], events: [
      { type: 'read', thread: '77009998877', external_id: 'wamid.out', at: '2026-12-24T10:00:00+00:00' },
    ] } });
    expect(mocks.findOrCreateChannel).not.toHaveBeenCalled();
    expect(mocks.findChannelMessage).toHaveBeenCalledWith('ch1', 'wamid.out');
    const [event] = mocks.emitEvent.mock.calls[0];
    expect(event.eventUniversalIdentifier).toBe(MESSAGE_READ_EVENT_UNIVERSAL_IDENTIFIER);
    expect(event.id).toMatch(/^separator-message-read\.[0-9a-f]{64}$/);
    expect(event.properties).toEqual({
      connectedAccountId: 'c1', messageId: 'm1', messageThreadId: 't1', messageChannelId: 'ch1', knot: 7,
      readerHandle: '+77009998877', readerPersonId: 'person-1', readAt: '2026-12-24T10:00:00+00:00',
    });
  });

  it('ignores a receipt for a client message and events of an unknown channel', async () => {
    mocks.findChannelMessage.mockResolvedValue({ messageId: 'm1', messageThreadId: 't1', isOutgoing: false });
    const events = [{ type: 'read' as const, thread: '1', external_id: 'x' }];
    await runIngest({ authorization: 'Bearer x', body: { ...body, messages: [], events } });
    mocks.findChannel.mockResolvedValue(undefined);
    await runIngest({ authorization: 'Bearer x', body: { ...body, messages: [], events } });
    expect(mocks.emitEvent).not.toHaveBeenCalled();
    expect(mocks.findChannelMessage).toHaveBeenCalledTimes(1);
  });

  it('deletes messages the client deleted', async () => {
    await runIngest({ authorization: 'Bearer x', body: { ...body, messages: [], events: [
      { type: 'deleted', thread: '555', external_ids: ['tg:1:10', 'tg:1:11'] },
    ] } });
    expect(mocks.deleteChannelMessages).toHaveBeenCalledWith('ch1', ['tg:1:10', 'tg:1:11']);
  });

  it('tells the received event the account, the sender person and whether it is a group', async () => {
    mocks.resolvePeople.mockResolvedValue(new Map([['+77009998877', 'person-1']]));
    mocks.ingestMessages.mockResolvedValue([
      { externalId: 'w1', messageId: 'm1', messageThreadId: 't1', hasAttachments: false },
      { externalId: 'w2', messageId: 'm2', messageThreadId: 't2', hasAttachments: false },
    ]);
    await runIngest({ authorization: 'Bearer x', body: { ...body, messages: [
      { external_id: 'w1', thread: '77009998877', text: 'hi', from: { handle: '+77009998877', name: 'Jane' } },
      { external_id: 'w2', thread: '120363000@g.us', text: 'all', from: { handle: '+77005554433' } },
    ] } });
    const [direct, group] = mocks.emitEvent.mock.calls.map(([event]) => event.properties);
    expect(direct).toMatchObject({ connectedAccountId: 'c1', senderPersonId: 'person-1', isGroupChat: false });
    expect(group).toMatchObject({ connectedAccountId: 'c1', isGroupChat: true });
    expect(group).not.toHaveProperty('senderPersonId');
  });
});
