// Twenty's call log as the softphone's call history.

type Participant = {
  role: 'FROM' | 'TO';
  handle: string | null;
  displayName: string | null;
  personId?: string | null;
  person: { name: { firstName: string | null; lastName: string | null } | null } | null;
};

export type CallNode = {
  id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  status: string;
  startedAt: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  callParticipants: { edges: { node: Participant }[] } | null;
  callRecordings?: { edges: { node: { audio: ({ url: string | null } | null)[] | null } }[] } | null;
};

export type HistoryItem = {
  id: string;
  outbound: boolean;
  status: string;
  name: string;
  number: string;
  personId: string | null;
  startedAt: string | null;
  seconds: number | null;
  recording: string | null;
};

export const CALL_FIELDS = {
  id: true,
  direction: true,
  status: true,
  startedAt: true,
  answeredAt: true,
  endedAt: true,
  callParticipants: {
    edges: {
      node: {
        role: true,
        handle: true,
        displayName: true,
        personId: true,
        person: { name: { firstName: true, lastName: true } },
      },
    },
  },
  callRecordings: { edges: { node: { audio: { url: true } } } },
} as const;

// The client is the caller of an inbound call and the callee of an outbound one; the other side is the line.
export const toHistoryItem = (call: CallNode): HistoryItem | null => {
  const clientRole = call.direction === 'OUTBOUND' ? 'TO' : 'FROM';
  const client = call.callParticipants?.edges.map((edge) => edge.node).find((node) => node.role === clientRole);
  const number = (client?.handle ?? '').replace(/\D/g, '');
  if (!number) return null;
  const personName = [client?.person?.name?.firstName, client?.person?.name?.lastName].filter(Boolean).join(' ');
  const answered = call.answeredAt && call.endedAt;
  return {
    id: call.id,
    outbound: call.direction === 'OUTBOUND',
    status: call.status,
    name: personName || client?.displayName || `+${number}`,
    number,
    personId: client?.personId ?? null,
    startedAt: call.startedAt,
    seconds: answered ? Math.max(0, Math.round((Date.parse(call.endedAt!) - Date.parse(call.answeredAt!)) / 1000)) : null,
    recording: call.callRecordings?.edges.flatMap((edge) => edge.node.audio ?? []).find((file) => file?.url)?.url ?? null,
  };
};

export type ContactGroup = { number: string; name: string; personId: string | null; count: number; last: HistoryItem };

// One row per client number, newest first: the latest call stands for the contact.
export const groupByContact = (items: HistoryItem[]): ContactGroup[] => {
  const groups = new Map<string, ContactGroup>();
  for (const item of items) {
    const group = groups.get(item.number);
    if (group) {
      group.count += 1;
      group.personId = group.personId ?? item.personId;
    } else {
      groups.set(item.number, { number: item.number, name: item.name, personId: item.personId, count: 1, last: item });
    }
  }
  return [...groups.values()];
};

// New and changed calls of a refreshed first page replace their copies; calls loaded by "Show more" stay below.
export const mergeHistory = (fresh: HistoryItem[], current: HistoryItem[]): HistoryItem[] => {
  const ids = new Set(fresh.map((item) => item.id));
  return [...fresh, ...current.filter((item) => !ids.has(item.id))];
};

// A search for a phone number matches the stored digits whatever the member typed around them (+, spaces, dashes).
export const searchPattern = (query: string) => {
  const text = query.trim();
  const digits = text.replace(/\D/g, '');
  return /^[\d\s()+-]+$/.test(text) && digits ? `%${digits}%` : `%${text}%`;
};
