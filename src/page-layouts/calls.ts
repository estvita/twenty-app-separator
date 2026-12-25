import { definePageLayout, PageLayoutTabLayoutMode } from 'twenty-sdk/define';

import {
  CALLS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  CALLS_PAGE_TAB_UNIVERSAL_IDENTIFIER,
  CALLS_PAGE_WIDGET_UNIVERSAL_IDENTIFIER,
  SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// "WhatsApp Calls" page of the left menu: the softphone, where members answer and place WhatsApp calls.
export default definePageLayout({
  universalIdentifier: CALLS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
  name: 'WhatsApp Calls',
  type: 'STANDALONE_PAGE',
  tabs: [
    {
      universalIdentifier: CALLS_PAGE_TAB_UNIVERSAL_IDENTIFIER,
      title: 'Softphone',
      position: 0,
      icon: 'IconPhone',
      layoutMode: PageLayoutTabLayoutMode.VERTICAL_LIST,
      widgets: [
        {
          universalIdentifier: CALLS_PAGE_WIDGET_UNIVERSAL_IDENTIFIER,
          title: 'Softphone',
          type: 'FRONT_COMPONENT',
          configuration: {
            configurationType: 'FRONT_COMPONENT',
            frontComponentUniversalIdentifier: SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
          },
        },
      ],
    },
  ],
});
