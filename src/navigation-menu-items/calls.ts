import { defineNavigationMenuItem, NavigationMenuItemType } from 'twenty-sdk/define';

import {
  CALLS_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
  CALLS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// Last in the left menu: Twenty opens the first menu item after sign-in, and an app page must not take that place.
export default defineNavigationMenuItem({
  universalIdentifier: CALLS_NAVIGATION_MENU_ITEM_UNIVERSAL_IDENTIFIER,
  type: NavigationMenuItemType.PAGE_LAYOUT,
  name: 'WhatsApp Calls',
  icon: 'IconPhone',
  position: 100,
  pageLayoutUniversalIdentifier: CALLS_PAGE_LAYOUT_UNIVERSAL_IDENTIFIER,
});
