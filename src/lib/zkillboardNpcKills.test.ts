import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearNpcKillsCache,
  fetchNpcCorporationKills,
  NPC_KILLS_CACHE_MS,
  NPC_KILLS_MAX_PAGES,
  NPC_KILLS_PAGE_SIZE,
} from './zkillboardNpcKills';

const TRUE_POWER = 1000162;
const DAY_SECONDS = 86_400;
const NOW = Date.UTC(2026, 11, 24, 1);

const row = (id: number) => ({
  killmail_id: id,
  killmail_time: '2026-12-24T00:55:00Z',
  solar_system_id: 30002768,
  victim: { ship_type_id: 587 },
  attackers: [{ corporation_id: TRUE_POWER, ship_type_id: 56868 }, { damage_done: 3 }],
  zkb: { hash: `h${id}`, npc: true },
});
const fullPage = Array.from({ length: NPC_KILLS_PAGE_SIZE }, (_, i) => row(i + 1));

describe('fetchNpcCorporationKills', () => {
  const fetchMock = vi.fn();
  const answer = (body: unknown) => new Response(JSON.stringify(body));
  const read = () => fetchNpcCorporationKills(TRUE_POWER, DAY_SECONDS);

  beforeEach(() => {
    clearNpcKillsCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps kills made by NPCs alone, with each attacker ship, and drops malformed rows', async () => {
    fetchMock.mockResolvedValue(answer([row(1), { killmail_id: 2 }]));
    expect((await read())?.kills).toEqual([
      {
        killmailId: 1,
        systemId: 30002768,
        time: Date.UTC(2026, 11, 24, 0, 55),
        attackerTypeIds: [56868],
      },
    ]);
  });

  it('reads on while pages are full, then serves later readers from memory', async () => {
    fetchMock.mockResolvedValueOnce(answer(fullPage)).mockResolvedValueOnce(answer([row(900)]));
    expect((await read())?.kills).toHaveLength(NPC_KILLS_PAGE_SIZE + 1);
    await read();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('/page/2/');
  });

  it('is null, never a partial list, when a later page fails or the pages never end', async () => {
    fetchMock
      .mockResolvedValueOnce(answer(fullPage))
      .mockResolvedValueOnce(answer({ error: 'no' }));
    expect(await read()).toBeNull();
    fetchMock.mockImplementation(async () => answer(fullPage));
    expect(await read()).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2 + NPC_KILLS_MAX_PAGES);
  });

  it('serves the last good feed, still dated when it was read, once a refresh fails', async () => {
    fetchMock.mockResolvedValueOnce(answer([row(1)]));
    await read();
    vi.setSystemTime(NOW + NPC_KILLS_CACHE_MS + 1);
    fetchMock.mockResolvedValueOnce(new Response('', { status: 429 }));
    const feed = await read();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(feed?.kills).toHaveLength(1);
    expect(feed?.fetchedAt).toEqual(new Date(NOW));
  });
});
