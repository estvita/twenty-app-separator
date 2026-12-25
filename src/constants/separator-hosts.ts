// Separator servers the app may call and show in a frame. The published build allows only separator.biz and its
// subdomains. SEPARATOR_DEV_ORIGIN (an https origin, read when the manifest is built, for example
// `SEPARATOR_DEV_ORIGIN=https://dev.example.com twenty app publish --private`) adds one test server to a private
// build; never set it for a marketplace build.
const DEV_ORIGIN = (process.env.SEPARATOR_DEV_ORIGIN ?? '').trim();

const devOrigin = (): string | null => {
  if (!DEV_ORIGIN) return null;
  const url = new URL(DEV_ORIGIN);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.port) {
    throw new Error('SEPARATOR_DEV_ORIGIN must be an https origin without a path or port');
  }
  return url.origin;
};

export const SEPARATOR_OUTBOUND_HOSTS = [
  'separator.biz', '*.separator.biz',
  ...(devOrigin() ? [new URL(devOrigin()!).hostname] : []),
];

export const SEPARATOR_FRAME_ORIGINS = ['https://separator.biz', ...(devOrigin() ? [devOrigin()!] : [])];
