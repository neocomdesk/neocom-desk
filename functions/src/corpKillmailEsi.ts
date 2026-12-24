import { ESI_BASE, esiGet } from './esiClient.js';
import { isPlainRecord } from './guards.js';

export const MAX_KILLMAIL_PAGES = 5;
const HASH = /^[0-9a-f]{40}$/;

export interface KillmailListEntry {
  killmailId: number;
  hash: string;
}

export type CorpKillmailList =
  | { kind: 'ok'; killmails: KillmailListEntry[]; pages: number }
  | { kind: 'refused' }
  | { kind: 'backoff' }
  | { kind: 'unavailable' };

export type CorpKillmailReader = (
  corporationId: number,
  accessToken: string
) => Promise<CorpKillmailList>;

function entryOf(raw: unknown): KillmailListEntry[] {
  if (!isPlainRecord(raw)) return [];
  const { killmail_id: id, killmail_hash: hash } = raw;
  if (!Number.isSafeInteger(id) || typeof hash !== 'string' || !HASH.test(hash)) return [];
  return [{ killmailId: id as number, hash }];
}

export function readCorpKillmails(fetchImpl: typeof fetch = fetch): CorpKillmailReader {
  return async (corporationId, accessToken) => {
    const killmails: KillmailListEntry[] = [];
    let pages = 1;
    for (let page = 1; page <= Math.min(pages, MAX_KILLMAIL_PAGES); page += 1) {
      const got = await esiGet(
        `${ESI_BASE}/corporations/${corporationId}/killmails/recent/?page=${page}`,
        { token: accessToken, fetchImpl }
      );
      if (got.kind === 'forbidden') return { kind: 'refused' };
      if (got.kind === 'backoff') return { kind: 'backoff' };
      if (got.kind !== 'ok' || !Array.isArray(got.body)) return { kind: 'unavailable' };
      killmails.push(...got.body.flatMap(entryOf));
      pages = Number(got.headers.get('X-Pages')) || 1;
    }
    return { kind: 'ok', killmails, pages };
  };
}
