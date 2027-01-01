import { ESI_USER_AGENT } from './esiClient.js';
import { isRecord } from './guards.js';

export const YOUTUBE_CHANNEL_HANDLE = 'neocomdesk';
export const YOUTUBE_PAGE_SIZE = 50;
const API = 'https://www.googleapis.com/youtube/v3';

export type ListYouTube = (
  path: string,
  params: Record<string, string>
) => Promise<unknown[] | null>;

export function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

export function stringField(value: unknown, key: string): string {
  const found = field(value, key);
  return typeof found === 'string' ? found : '';
}

export function youtubeLister(fetchImpl: typeof fetch, apiKey: string): ListYouTube {
  return async (path, params) => {
    const items: unknown[] = [];
    let pageToken = '';
    do {
      const query = new URLSearchParams({ ...params, key: apiKey });
      if (pageToken) query.set('pageToken', pageToken);
      const response = await fetchImpl(`${API}/${path}?${query}`, {
        headers: { Accept: 'application/json', 'User-Agent': ESI_USER_AGENT },
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) return null;
      const body: unknown = await response.json().catch(() => null);
      const page = field(body, 'items');
      if (!Array.isArray(page)) return null;
      items.push(...page);
      pageToken = stringField(body, 'nextPageToken');
    } while (pageToken);
    return items;
  };
}
