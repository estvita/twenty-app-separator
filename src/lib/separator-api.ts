import { separatorUrl } from 'src/lib/separator-url';

export class SeparatorApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// POST to a Separator API on behalf of a connection; a refusal carries Separator's own error text.
export const callSeparator = async <T>(
  accessToken: string,
  path: string,
  body: unknown,
  timeoutMs = 25000,
): Promise<T> => {
  const response = await fetch(`${separatorUrl()}${path}`, {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    let detail = '';
    try {
      const data = await response.json() as { error?: unknown };
      if (typeof data.error === 'string') detail = `: ${data.error}`;
    } catch {
      // Not JSON: the status code says enough.
    }
    throw new SeparatorApiError(response.status, `Separator ${path} failed: HTTP ${response.status}${detail}`);
  }
  return await response.json() as T;
};
