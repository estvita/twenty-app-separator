import {
  PERSON_OLX_ID_FIELD_UNIVERSAL_IDENTIFIER,
  PERSON_TELEGRAM_ID_FIELD_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// Standard Person `phones` field (checked against core.fieldMetadata); STANDARD_OBJECT came back empty at runtime.
export const PERSON_PHONES_FIELD_UNIVERSAL_IDENTIFIER = '20202020-0638-448e-8825-439134618022';

export type PersonHandleField = {
  name: 'separatorTelegramId' | 'separatorOlxId';
  universalIdentifier: string;
};

// Channels without phone numbers identify clients by a service id kept in a Person field of this app.
const FIELD_BY_SERVICE: Record<string, PersonHandleField> = {
  telegram: { name: 'separatorTelegramId', universalIdentifier: PERSON_TELEGRAM_ID_FIELD_UNIVERSAL_IDENTIFIER },
  olx: { name: 'separatorOlxId', universalIdentifier: PERSON_OLX_ID_FIELD_UNIVERSAL_IDENTIFIER },
};

export const personHandleField = (service: string | undefined): PersonHandleField | undefined =>
  service ? FIELD_BY_SERVICE[service] : undefined;

export const personHandleFieldByIdentifier = (universalIdentifier: string | null | undefined) =>
  Object.values(FIELD_BY_SERVICE).find((field) => field.universalIdentifier === universalIdentifier);
