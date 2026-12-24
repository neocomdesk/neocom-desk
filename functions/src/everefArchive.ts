import { PassThrough, Readable, pipeline } from 'node:stream';
import unbzip2Stream from 'unbzip2-stream';
import { ESI_USER_AGENT } from './esiClient.js';

export async function fetchEveRef(
  url: string,
  options: { fetchImpl?: typeof fetch; timeoutMs?: number } = {}
): Promise<Response | null> {
  const { fetchImpl = fetch, timeoutMs } = options;
  const response = await fetchImpl(url, {
    headers: { 'User-Agent': ESI_USER_AGENT },
    ...(timeoutMs === undefined ? {} : { signal: AbortSignal.timeout(timeoutMs) }),
  });
  if (response.status === 404) return null;
  if (!response.ok || !response.body) {
    throw new Error(`EVE Ref archive fetch failed: HTTP ${response.status} for ${url}`);
  }
  return response;
}

export function unpackBz2(response: Response): Readable {
  const body = response.body as import('node:stream/web').ReadableStream<Uint8Array>;
  return pipeline(Readable.fromWeb(body), unbzip2Stream(), new PassThrough(), () => {});
}
