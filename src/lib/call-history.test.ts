import { describe, expect, it } from 'vitest';

import { type CallNode, groupByContact, type HistoryItem, mergeHistory, searchPattern, toHistoryItem } from 'src/lib/call-history';

const call = (overrides: Partial<CallNode>, participants: NonNullable<CallNode['callParticipants']>['edges']): CallNode => ({
  id: 'c1', direction: 'INBOUND', status: 'ANSWERED', startedAt: '2026-12-24T10:00:00Z',
  answeredAt: '2026-12-24T10:00:05Z', endedAt: '2026-12-24T10:01:10Z',
  callParticipants: { edges: participants }, ...overrides,
});

const participant = (role: 'FROM' | 'TO', handle: string, displayName: string | null = null, person = null) =>
  ({ node: { role, handle, displayName, person } });

describe('toHistoryItem', () => {
  it('takes the caller of an inbound call and the talk time', () => {
    const client = { node: { ...participant('FROM', '+7 701 111 22 33', 'Ann').node, personId: 'p1' } };
    const item = toHistoryItem(call({}, [client, participant('TO', '+77000000000')]));
    expect(item).toMatchObject({ number: '77011112233', name: 'Ann', personId: 'p1', outbound: false, seconds: 65 });
  });

  it('takes the callee of an outbound call and prefers the person name', () => {
    const person = { name: { firstName: 'Bob', lastName: 'Lee' } } as never;
    const item = toHistoryItem(call({ direction: 'OUTBOUND', answeredAt: null }, [
      participant('FROM', '+77000000000'), participant('TO', '+15550001111', 'WhatsApp name', person),
    ]));
    expect(item).toMatchObject({ number: '15550001111', name: 'Bob Lee', outbound: true, seconds: null });
  });

  it('takes the recording link', () => {
    const item = toHistoryItem(call({ callRecordings: { edges: [{ node: { audio: [null, { url: 'https://files/a.ogg' }] } }] } }, [
      participant('FROM', '77011112233'),
    ]));
    expect(item?.recording).toBe('https://files/a.ogg');
  });

  it('skips a call without the client number', () => {
    expect(toHistoryItem(call({}, [participant('TO', '+77000000000')]))).toBeNull();
  });
});

const item = (id: string, number: string, status = 'ANSWERED'): HistoryItem =>
  ({ id, number, name: `+${number}`, personId: null, outbound: false, status, startedAt: null, seconds: null, recording: null });

describe('groupByContact', () => {
  it('keeps one row per number with its latest call and the call count', () => {
    const groups = groupByContact([item('1', '111'), item('2', '222'), item('3', '111')]);
    expect(groups.map((group) => [group.number, group.count, group.last.id])).toEqual([['111', 2, '1'], ['222', 1, '2']]);
  });
});

describe('mergeHistory', () => {
  it('puts the refreshed first page on top and keeps the older loaded calls', () => {
    const merged = mergeHistory([item('3', '333'), item('1', '111', 'NO_ANSWER')], [item('1', '111'), item('2', '222')]);
    expect(merged.map((entry) => [entry.id, entry.status])).toEqual([['3', 'ANSWERED'], ['1', 'NO_ANSWER'], ['2', 'ANSWERED']]);
  });
});

describe('searchPattern', () => {
  it('searches a typed phone number by its digits', () => {
    expect(searchPattern(' +7 (701) 111-22 ')).toBe('%770111122%');
  });

  it('searches a name as typed', () => {
    expect(searchPattern(' Ann ')).toBe('%Ann%');
  });
});
