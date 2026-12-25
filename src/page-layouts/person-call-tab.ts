import { definePageLayoutTab, PageLayoutTabLayoutMode, STANDARD_PAGE_LAYOUT } from 'twenty-sdk/define';

import {
  PERSON_CALL_TAB_UNIVERSAL_IDENTIFIER,
  PERSON_CALL_WIDGET_UNIVERSAL_IDENTIFIER,
  SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// "WhatsApp call" tab of a person: the softphone with the person's phone ready to call.
export default definePageLayoutTab({
  universalIdentifier: PERSON_CALL_TAB_UNIVERSAL_IDENTIFIER,
  pageLayoutUniversalIdentifier: STANDARD_PAGE_LAYOUT.personRecordPage.universalIdentifier,
  title: 'WhatsApp call',
  position: 900,
  icon: 'IconPhone',
  layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
  widgets: [
    {
      universalIdentifier: PERSON_CALL_WIDGET_UNIVERSAL_IDENTIFIER,
      title: 'WhatsApp call',
      type: 'FRONT_COMPONENT',
      configuration: {
        configurationType: 'FRONT_COMPONENT',
        frontComponentUniversalIdentifier: SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
      },
    },
  ],
});
