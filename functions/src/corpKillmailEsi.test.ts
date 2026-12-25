import { describe, expect, it } from 'vitest';
import { MAX_KILLMAIL_PAGES, readCorpKillmails } from './corpKillmailEsi.js';

const HASH = 'a'.repeat(40);
const answer = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers });

describe('readCorpKillmails', () => {
  it('walks the pages with the token and keeps only well-formed references', async () => {
    const seen: string[] = [];
    const read = readCorpKillmails((async (url: string, init: RequestInit) => {
      seen.push(`${url} ${new Headers(init.headers).get('Authorization')}`);
      const page = Number(new URL(url).searchParams.get('page'));
      return answer(
        page === 1
          ? [{ killmail_id: 2, killmail_hash: HASH }, { killmail_id: 'x' }, null]
          : [{ killmail_id: 1, killmail_hash: HASH }],
        200,
        { 'X-Pages': '2' }
      );
    }) as typeof fetch);
    expect(await read(98000001, 'token')).toEqual({
      kind: 'ok',
      pages: 2,
      killmails: [
        { killmailId: 2, hash: HASH },
        { killmailId: 1, hash: HASH },
      ],
    });
    expect(seen).toHaveLength(2);
    expect(seen[0]).toMatch(/\/corporations\/98000001\/killmails\/recent\/\?page=1 Bearer token$/);
  });

  it('never reads more than the page cap', async () => {
    let reads = 0;
    const read = readCorpKillmails((async () => {
      reads += 1;
      return answer([], 200, { 'X-Pages': '99' });
    }) as typeof fetch);
    expect(await read(1, 't')).toMatchObject({ kind: 'ok', pages: 99 });
    expect(reads).toBe(MAX_KILLMAIL_PAGES);
  });

  it.each([
    [403, 'refused'],
    [401, 'unavailable'],
    [429, 'backoff'],
    [420, 'backoff'],
    [502, 'unavailable'],
  ])('answers HTTP %i as %s', async (status, kind) => {
    const read = readCorpKillmails((async () => answer({}, status)) as typeof fetch);
    expect(await read(1, 't')).toEqual({ kind });
  });
});
