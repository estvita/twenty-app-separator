import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { CoreApiClient } from 'twenty-client-sdk/core';

import { type PersonHandleField } from 'src/lib/person-handle-field';

// A client of a channel: its handle in the channel (E.164 number or service id) and the name it shows.
export type Counterpart = { handle: string; name?: string; isDirectChat: boolean };

type PersonPhones = {
  primaryPhoneNumber?: string | null;
  primaryPhoneCallingCode?: string | null;
  additionalPhones?: { number?: string | null; callingCode?: string | null }[] | null;
};

const CALLING_CODE_MAX_DIGITS = 3;
const PEOPLE_SHARING_FIRST_NAME_MAX_COUNT = 200;

const client = () => new CoreApiClient({ runAs: 'application' });
const digitsOf = (value: string | null | undefined) => (value ?? '').replace(/\D/g, '');

// Twenty keeps the calling code apart from the number, and its length is unknown here.
const storedNumberCandidates = (digits: string) =>
  Array.from({ length: CALLING_CODE_MAX_DIGITS + 1 }, (_, length) => digits.slice(length));

const hasPhone = (phones: PersonPhones | null | undefined, digits: string) =>
  [
    { callingCode: phones?.primaryPhoneCallingCode, number: phones?.primaryPhoneNumber },
    ...(phones?.additionalPhones ?? []),
  ].some(({ callingCode, number }) => digitsOf(callingCode) + digitsOf(number) === digits);

// People whose primary or additional phone is this number, calling code included.
export const findPersonIdsByPhone = async (handle: string): Promise<string[]> => {
  const digits = digitsOf(handle);
  if (!digits) return [];
  const candidates = storedNumberCandidates(digits).filter(Boolean);
  const { people } = await client().query({
    people: {
      __args: {
        first: 50,
        filter: {
          or: [
            { phones: { primaryPhoneNumber: { in: candidates } } },
            ...candidates.map((number) => ({ phones: { additionalPhones: { like: `%"${number}"%` } } })),
          ],
        },
      },
      edges: {
        node: {
          id: true,
          phones: {
            primaryPhoneNumber: true,
            primaryPhoneCallingCode: true,
            additionalPhones: { number: true, callingCode: true },
          },
        },
      },
    },
  });
  return (people?.edges ?? [])
    .filter(({ node }: { node: { id: string; phones?: unknown } }) => hasPhone(node.phones as PersonPhones, digits))
    .map(({ node }: { node: { id: string } }) => node.id);
};

export const findPersonIdsByHandleField = async (field: PersonHandleField, handle: string): Promise<string[]> => {
  const { people } = await client().query({
    people: {
      __args: { first: 2, filter: { [field.name]: { eq: handle } } },
      edges: { node: { id: true } },
    },
  });
  return (people?.edges ?? []).map(({ node }: { node: { id: string } }) => node.id);
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (character) => `\\${character}`);

const normalizeName = (value: string) =>
  value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');

// A service id is rarely in Twenty yet, so a person already there is often findable only by name: the one person
// with this full name (two words at least) and no id of this service. A homonym is never a match.
export const findPersonIdByName = async (field: PersonHandleField, name: string | undefined) => {
  const normalized = normalizeName(name ?? '');
  const [firstWord] = (name ?? '').trim().split(/\s+/);
  if (!/\p{L}/u.test(normalized) || !normalized.includes(' ') || !firstWord) return undefined;
  const { people } = await client().query({
    people: {
      __args: {
        first: PEOPLE_SHARING_FIRST_NAME_MAX_COUNT,
        filter: { name: { firstName: { ilike: `${escapeLike(firstWord)}%` } } },
      },
      totalCount: true,
      edges: { node: { id: true, name: { firstName: true, lastName: true }, [field.name]: true } },
    },
  });
  const candidates = people?.edges ?? [];
  // Without every candidate in hand, a second person with the same name could be missed.
  if ((people?.totalCount ?? 0) > candidates.length) return undefined;
  const matching = candidates
    .map(({ node }: { node: unknown }) => node as { id: string; name?: { firstName?: string; lastName?: string } } & Record<string, unknown>)
    .filter((person: { name?: { firstName?: string; lastName?: string } }) => normalizeName(`${person.name?.firstName ?? ''} ${person.name?.lastName ?? ''}`) === normalized);
  const [person] = matching;
  return matching.length === 1 && person && !person[field.name] ? person.id : undefined;
};

const setPersonHandle = async (field: PersonHandleField, personId: string, handle: string) => {
  await client().mutation({
    updatePerson: { __args: { id: personId, data: { [field.name]: handle } }, id: true },
  });
};

// The same client always gets the same id, so a retried or concurrent push creates the person once.
const personIdFor = async (key: string) => {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`separator-person:${key}`)),
  ).slice(0, 16);
  digest[6] = (digest[6] & 0x0f) | 0x40;
  digest[8] = (digest[8] & 0x3f) | 0x80;
  const hex = [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

const splitName = (name: string | undefined, handle: string) => {
  const [firstName, ...rest] = (name?.trim() || handle).split(/\s+/);
  return { firstName: firstName ?? handle, lastName: rest.join(' ') };
};

const personData = (counterpart: Counterpart, field: PersonHandleField | undefined) => {
  const name = splitName(counterpart.name, counterpart.handle);
  if (field) return { name, [field.name]: counterpart.handle };
  const phone = parsePhoneNumberFromString(counterpart.handle);
  if (!phone?.isValid()) return undefined;
  return {
    name,
    phones: {
      primaryPhoneNumber: phone.nationalNumber,
      primaryPhoneCallingCode: `+${phone.countryCallingCode}`,
      primaryPhoneCountryCode: phone.country ?? null,
    },
  };
};

const findPersonIds = (counterpart: Counterpart, field: PersonHandleField | undefined) =>
  field ? findPersonIdsByHandleField(field, counterpart.handle) : findPersonIdsByPhone(counterpart.handle);

const insertPerson = async (data: Record<string, unknown>, id?: string) => {
  const { createPerson } = await client().mutation({
    createPerson: { __args: { data: id ? { id, ...data } : data }, id: true },
  });
  if (!createPerson) throw new Error('Could not create person');
  return createPerson.id;
};

const createPerson = async (counterpart: Counterpart, field: PersonHandleField | undefined) => {
  const data = personData(counterpart, field);
  if (!data) return undefined;
  const id = await personIdFor(`${field?.name ?? 'phone'}:${counterpart.handle}`);
  try {
    return await insertPerson(data, id);
  } catch (error) {
    // Another push created the person meanwhile, or the computed id belongs to a deleted person.
    const [existing] = await findPersonIds(counterpart, field);
    if (existing) return existing;
    if (!(error instanceof Error && error.message.includes('person_pkey'))) throw error;
    return insertPerson(data);
  }
};

// Find a Person for every client before the messages are written, as Twenty's own channel apps do. Phone channels
// match the Phones field (primary and additional numbers); other channels match this app's id field and, in a
// direct chat, a unique full name, which then gets the id so later messages match on it. Unmatched clients get a
// new Person only when the contact creation policy allows it.
export const resolvePeople = async ({
  counterparts,
  field,
  createMissing,
}: {
  counterparts: Counterpart[];
  field: PersonHandleField | undefined;
  createMissing: (counterpart: Counterpart) => boolean;
}): Promise<Map<string, string>> => {
  const personIdByHandle = new Map<string, string>();
  for (const counterpart of counterparts) {
    if (personIdByHandle.has(counterpart.handle)) continue;
    let personId: string | undefined = (await findPersonIds(counterpart, field))[0];
    if (!personId && field && counterpart.isDirectChat) {
      personId = await findPersonIdByName(field, counterpart.name);
      if (personId) await setPersonHandle(field, personId, counterpart.handle);
    }
    if (!personId && createMissing(counterpart)) {
      try {
        personId = await createPerson(counterpart, field);
      } catch (error) {
        console.warn(`Could not create the person for ${counterpart.handle}`, error);
      }
    }
    if (personId) personIdByHandle.set(counterpart.handle, personId);
  }
  return personIdByHandle;
};
