import { defineCommandMenuItem, isSelectAll, STANDARD_OBJECT } from 'twenty-sdk/define';

import {
  CALL_COMMAND_UNIVERSAL_IDENTIFIER,
  SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

// Opens the softphone in the side panel with the selected person's phone.
export default defineCommandMenuItem({
  universalIdentifier: CALL_COMMAND_UNIVERSAL_IDENTIFIER,
  label: 'Call on WhatsApp',
  shortLabel: 'WhatsApp call',
  availabilityType: 'RECORD_SELECTION',
  availabilityObjectUniversalIdentifier: STANDARD_OBJECT.person.universalIdentifier,
  conditionalAvailabilityExpression: !isSelectAll,
  frontComponentUniversalIdentifier: SOFTPHONE_COMPONENT_UNIVERSAL_IDENTIFIER,
});
