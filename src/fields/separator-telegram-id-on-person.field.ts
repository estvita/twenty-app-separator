import { defineField, FieldType, STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS } from 'twenty-sdk/define';

import { PERSON_TELEGRAM_ID_FIELD_UNIVERSAL_IDENTIFIER } from 'src/constants/universal-identifiers';

export default defineField({
  universalIdentifier: PERSON_TELEGRAM_ID_FIELD_UNIVERSAL_IDENTIFIER,
  objectUniversalIdentifier: STANDARD_OBJECT_UNIVERSAL_IDENTIFIERS.person.universalIdentifier,
  type: FieldType.TEXT,
  name: 'separatorTelegramId',
  label: 'Telegram ID (Separator)',
  description: 'Numeric Telegram user id. Messages of Separator Telegram bots link to the person on it.',
  icon: 'IconBrandTelegram',
  isNullable: true,
});
