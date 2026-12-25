import { CoreApiClient } from 'twenty-client-sdk/core';
import { MetadataApiClient } from 'twenty-client-sdk/metadata';
import { type AppConnection, listConnections, sendInboxMessage } from 'twenty-sdk/logic-function';

import { CALL_RECORDING_AUDIO_FIELD_UNIVERSAL_IDENTIFIER, PROVIDER_NAME } from 'src/constants/universal-identifiers';
import { isInboxPermissionPending } from 'src/lib/inbox-permission';
import { getSendNotifications } from 'src/lib/notification-preferences';
import { resolvePeople } from 'src/lib/people';
import { getContactCreationPolicy, isContactCreationAllowed } from 'src/lib/person-preferences';

// A WhatsApp call of the Separator softphone: `ringing` while it rings, `ended` once, when it is over (with a signed
// link to the recording, kept by Separator for 2 days).
export type PushCall = {
  type: 'ringing' | 'ended';
  external_id: string;
  direction: 'INBOUND' | 'OUTBOUND';
  status: 'RINGING' | 'IN_PROGRESS' | 'ANSWERED' | 'NO_ANSWER' | 'BUSY' | 'VOICEMAIL' | 'FAILED';
  client: string;
  client_name?: string;
  line: string;
  started_at?: string | null;
  answered_at?: string | null;
  ended_at?: string | null;
  duration?: number;
  note?: string;
  operator?: { name?: string; member_id?: string | null } | null;
  recording?: string | null;
};

const RECORDING_TIMEOUT_MS = 30000;

const client = () => new CoreApiClient({ runAs: 'application' });

// The same call always gets the same record ids, so a retried push writes each record once (create with upsert).
const stableId = async (key: string) => {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`separator-call:${key}`)),
  ).slice(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const caller = (call: PushCall) => (call.client_name ? `${call.client_name} (${call.client})` : call.client);

// Every member with a Separator connection answers the workspace's calls: each of them hears about a ringing call
// in the Inbox (web push included), unless the member turned Separator notifications off.
export const notifyRingingCall = async (call: PushCall) => {
  if (call.direction !== 'INBOUND' || await isInboxPermissionPending()) return { notified: 0 };
  const memberIds = [...new Set(
    (await listConnections({ providerName: PROVIDER_NAME }))
      .map((connection) => connection.workspaceMemberId)
      .filter((memberId): memberId is string => Boolean(memberId)),
  )];
  const enabled = [];
  for (const memberId of memberIds) {
    if (await getSendNotifications(memberId)) enabled.push(memberId);
  }
  if (!enabled.length) return { notified: 0 };
  await sendInboxMessage({
    workspaceMemberIds: enabled,
    threadKey: `separator-call:${call.external_id}`,
    idempotencyKey: `separator-call-ringing:${call.external_id}`,
    title: `WhatsApp: ${caller(call)}`,
    text: `Incoming WhatsApp call to ${call.line}. Answer it on the WhatsApp Calls page.`,
  });
  return { notified: enabled.length };
};

const callTitle = (call: PushCall) => {
  const title = `WhatsApp ${call.direction === 'INBOUND' ? 'call from' : 'call to'} ${call.client_name || call.client}`;
  return call.note && call.status !== 'ANSWERED' ? `${title}: ${call.note}` : title;
};

type Participant = {
  id: string;
  callId: string;
  role: 'FROM' | 'TO';
  handle: string;
  displayName: string | null;
  personId?: string | null;
  workspaceMemberId?: string | null;
};

const createParticipants = async (data: Participant[]) => {
  try {
    await client().mutation({ createCallParticipants: { __args: { data, upsert: true }, id: true } });
  } catch (error) {
    // The member who answered may be gone from the workspace: the call is still logged, without the member.
    if (!data.some((participant) => participant.workspaceMemberId)) throw error;
    console.warn('Call participants written without the workspace member', error);
    await client().mutation({
      createCallParticipants: {
        __args: { data: data.map(({ workspaceMemberId: _member, ...participant }) => participant), upsert: true },
        id: true,
      },
    });
  }
};

// The recording into Twenty's file storage, as the call's call recording. A link that no longer works (Separator
// keeps recordings for 2 days) leaves the call without it.
const storeRecording = async (call: PushCall, callId: string) => {
  if (!call.recording) return false;
  const recordingId = await stableId(`${call.external_id}:recording`);
  const { callRecordings } = await client().query({
    callRecordings: { __args: { filter: { id: { eq: recordingId } }, first: 1 }, edges: { node: { id: true } } },
  });
  if (callRecordings?.edges?.length) return true;
  const response = await fetch(call.recording, { signal: AbortSignal.timeout(RECORDING_TIMEOUT_MS) });
  if (response.status >= 400 && response.status < 500 && response.status !== 408 && response.status !== 429) {
    console.warn(`Call recording skipped: HTTP ${response.status}`);
    return false;
  }
  if (!response.ok) throw new Error(`Call recording download failed: HTTP ${response.status}`);
  const filename = `whatsapp-call-${call.external_id}.webm`;
  const file = await new MetadataApiClient().uploadFile({
    fileBuffer: new Uint8Array(await response.arrayBuffer()),
    filename,
    fieldMetadataUniversalIdentifier: CALL_RECORDING_AUDIO_FIELD_UNIVERSAL_IDENTIFIER,
  });
  await client().mutation({
    createCallRecording: {
      __args: {
        data: {
          id: recordingId,
          title: callTitle(call),
          status: 'COMPLETED',
          startedAt: call.answered_at ?? call.started_at ?? null,
          endedAt: call.ended_at ?? null,
          audio: [{ fileId: file.id, label: filename }],
          callId,
        },
        upsert: true,
      },
      id: true,
    },
  });
  return true;
};

// The finished call in Twenty's call log: the call, its two participants (the client and the line with the member
// who answered or placed it), the client's person as the target (its timeline shows the call) and the recording.
export const logEndedCall = async (call: PushCall, connection: AppConnection) => {
  const callId = await stableId(call.external_id);
  const outbound = call.direction === 'OUTBOUND';
  const policy = await getContactCreationPolicy(connection.id);
  const people = await resolvePeople({
    counterparts: [{ handle: call.client, name: call.client_name || undefined, isDirectChat: true }],
    field: undefined,
    // A call the member placed counts as written to, as a sent message does.
    createMissing: () => isContactCreationAllowed(policy, outbound),
  });
  const personId = people.get(call.client) ?? null;

  await client().mutation({
    createCall: {
      __args: {
        data: {
          id: callId,
          title: callTitle(call),
          direction: call.direction,
          status: call.status,
          startedAt: call.started_at ?? null,
          answeredAt: call.answered_at ?? null,
          endedAt: call.ended_at ?? null,
          externalId: call.external_id,
        },
        upsert: true,
      },
      id: true,
    },
  });

  const clientParticipant = { handle: call.client, displayName: call.client_name || null, personId };
  const lineParticipant = {
    handle: call.line,
    displayName: call.operator?.name || null,
    workspaceMemberId: call.operator?.member_id || null,
  };
  const [from, to] = outbound ? [lineParticipant, clientParticipant] : [clientParticipant, lineParticipant];
  await createParticipants([
    { id: await stableId(`${call.external_id}:from`), callId, role: 'FROM', ...from },
    { id: await stableId(`${call.external_id}:to`), callId, role: 'TO', ...to },
  ]);
  if (personId) {
    await client().mutation({
      createCallTarget: {
        __args: {
          data: { id: await stableId(`${call.external_id}:target`), callId, targetPersonId: personId },
          upsert: true,
        },
        id: true,
      },
    });
  }
  const recording = await storeRecording(call, callId);
  return { callId, personId, recording };
};
