import { kv } from 'twenty-sdk/logic-function';

const key = (messageChannelId: string) => `separator-knot:${messageChannelId}`;

export const bindChannelToKnot = async (messageChannelId: string, knot: string | number) => {
  const knotId = String(knot);
  if (!knotId) throw new Error('Separator knot is required');

  const existing = await kv.get<string>(key(messageChannelId));
  if (existing && existing !== knotId) {
    throw new Error(`Message channel ${messageChannelId} already belongs to another Separator knot`);
  }
  await kv.set(key(messageChannelId), knotId);
};

export const getChannelKnot = (messageChannelId: string) => kv.get<string>(key(messageChannelId));
