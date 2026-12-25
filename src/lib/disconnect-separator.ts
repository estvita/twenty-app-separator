import { separatorUrl } from 'src/lib/separator-url';

export const disconnectSeparator = async (token: string) => {
  const response = await fetch(`${separatorUrl()}/api/twenty/connect/disconnect/`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Separator disconnect failed: HTTP ${response.status}`);
};
