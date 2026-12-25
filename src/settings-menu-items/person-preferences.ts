import { defineSettingsMenuItem } from 'twenty-sdk/define';

import {
  PERSON_PREFERENCES_COMPONENT_UNIVERSAL_IDENTIFIER,
  PERSON_PREFERENCES_MENU_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineSettingsMenuItem({
  universalIdentifier: PERSON_PREFERENCES_MENU_UNIVERSAL_IDENTIFIER,
  frontComponentUniversalIdentifier: PERSON_PREFERENCES_COMPONENT_UNIVERSAL_IDENTIFIER,
  title: 'separator.biz',
  icon: 'IconPlug',
  position: 0,
  scope: 'USER',
  slug: 'separator',
});
