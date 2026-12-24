import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearNpcKillsCache, fetchNpcCorporationKills, NPC_KILLS_PAGE_SIZE } from './zkillboard';

const row = (id: number) => ({
  killmail_id: id,
  killmail_time: '2026-12-24T00:55:00Z',
  solar_system_id: 30002768,
  attackers: [{ corporation_id: 1000162, ship_type_id: 56868 }, { damage_done: 3 }],
  zkb: { npc: true },
});

describe('fetchNpcCorporationKills', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    clearNpcKillsCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps kills zKillboard marks as NPC only, with each attacker ship', async () => {
    fetchMock.mockResolvedValue(new Response(JSON.stringify([row(1), { killmail_id: 2 }])));
    const feed = await fetchNpcCorporationKills(1000162);
    expect(feed?.kills).toEqual([
      {
        killmailId: 1,
        systemId: 30002768,
        time: Date.UTC(2026, 11, 24, 0, 55),
        attackerTypeIds: [56868],
      },
    ]);
  });

  it('reads on while pages are full, then serves later readers from memory', async () => {
    const full = Array.from({ length: NPC_KILLS_PAGE_SIZE }, (_, i) => row(i + 1));
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(full)))
      .mockResolvedValueOnce(new Response(JSON.stringify([row(900)])));
    const feed = await fetchNpcCorporationKills(1000162);
    expect(feed?.kills).toHaveLength(NPC_KILLS_PAGE_SIZE + 1);
    await fetchNpcCorporationKills(1000162);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain('/page/2/');
  });

  it('is null, never a partial list, when a later page answers an error', async () => {
    const full = Array.from({ length: NPC_KILLS_PAGE_SIZE }, (_, i) => row(i + 1));
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify(full)))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: 'no' })));
    expect(await fetchNpcCorporationKills(1000162)).toBeNull();
  });
});
