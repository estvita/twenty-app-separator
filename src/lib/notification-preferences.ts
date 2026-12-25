import { kv } from 'twenty-sdk/logic-function';

const key = (workspaceMemberId: string) => `send-notifications:${workspaceMemberId}`;

export const getSendNotifications = async (workspaceMemberId: string) =>
  (await kv.get<boolean>(key(workspaceMemberId))) !== false;

export const setSendNotifications = async (workspaceMemberId: string, enabled: boolean) =>
  kv.set(key(workspaceMemberId), enabled);
