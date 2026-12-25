import { defineApplication } from 'twenty-sdk/define';

import { SEPARATOR_FRAME_ORIGINS, SEPARATOR_OUTBOUND_HOSTS } from 'src/constants/separator-hosts';
import {
  APP_DESCRIPTION,
  APP_DISPLAY_NAME,
  APPLICATION_UNIVERSAL_IDENTIFIER,
} from 'src/constants/universal-identifiers';

export default defineApplication({
  universalIdentifier: APPLICATION_UNIVERSAL_IDENTIFIER,
  displayName: APP_DISPLAY_NAME,
  description: APP_DESCRIPTION,
  author: 'Separator',
  category: 'Communication',
  logo: 'public/logo.svg',
  galleryImages: [
    'public/gallery/1-calls-page.png',
    'public/gallery/2-messages.png',
    'public/gallery/3-contact-call.png',
    'public/gallery/4-connection-settings.png',
    'public/gallery/5-separator-workspace.png',
    'public/gallery/6-call-settings.png',
  ],
  websiteUrl: 'https://separator.biz',
  termsUrl: 'https://separator.biz/en/terms-of-service/',
  emailSupport: 'support@separator.biz',
  issueReportUrl: 'https://separator.biz/en/support/',
  allowedOutboundHosts: SEPARATOR_OUTBOUND_HOSTS,
  // The WhatsApp softphone is a Separator page shown in a frame; it needs the microphone. Exact origins only.
  requestedIframeMediaPermissions: SEPARATOR_FRAME_ORIGINS.map((origin) => ({ origin, microphone: true, camera: false })),
  serverVariables: {
    SEPARATOR_URL: {
      description: 'Separator address; empty means https://separator.biz',
      type: 'TEXT',
    },
  },
});
