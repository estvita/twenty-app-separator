import { kv } from 'twenty-sdk/logic-function';

// As in Twenty's own WhatsApp and Telegram apps, set for each Separator connection: create People for every client,
// only for clients the connection has written to, or never. Existing People are linked in every case.
export const CONTACT_CREATION_POLICIES = ['SENT_AND_RECEIVED', 'SENT', 'NONE'] as const;
export type ContactCreationPolicy = (typeof CONTACT_CREATION_POLICIES)[number];

const DEFAULT_POLICY: ContactCreationPolicy = 'SENT';
const key = (connectedAccountId: string) => `contact-creation-policy:${connectedAccountId}`;

export const isContactCreationPolicy = (value: unknown): value is ContactCreationPolicy =>
  CONTACT_CREATION_POLICIES.includes(value as ContactCreationPolicy);

export const getContactCreationPolicy = async (connectedAccountId: string): Promise<ContactCreationPolicy> => {
  const value = await kv.get(key(connectedAccountId));
  return isContactCreationPolicy(value) ? value : DEFAULT_POLICY;
};

export const setContactCreationPolicy = (connectedAccountId: string, policy: ContactCreationPolicy) =>
  kv.set(key(connectedAccountId), policy);

export const isContactCreationAllowed = (policy: ContactCreationPolicy, hasSentMessage: boolean) =>
  policy === 'SENT_AND_RECEIVED' || (policy === 'SENT' && hasSentMessage);
