// SEPARATOR_URL is a server variable, set in Admin Panel → Applications → Separator → Config. Which hosts the app may
// reach is the manifest's allowedOutboundHosts (src/constants/separator-hosts.ts), enforced by Twenty Cloud;
// on a self-hosted server the address is whatever its administrator sets.
const DEFAULT_SEPARATOR_URL = 'https://separator.biz';

export const separatorUrl = (): string => {
  const url = new URL(process.env.SEPARATOR_URL?.trim() || DEFAULT_SEPARATOR_URL);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.port) {
    throw new Error('SEPARATOR_URL must be an https origin without a path or port');
  }
  return url.origin;
};
