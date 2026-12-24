import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearRelatedKillsCache,
  fetchRelatedBattleKills,
  fetchRelatedKills,
  relatedKillsUrl,
} from './zkillboardRelated';

const TAMA = 30002813;
const AT = Date.UTC(2026, 11, 24, 1, 43, 29);

const raw = (killID: number, more: Record<string, unknown> = {}) => ({
  killID,
  dttm: { $date: { $numberLong: String(AT) } },
  involved: [
    { shipTypeID: 638, characterID: 7, isVictim: true, characterName: 'Vale Orin' },
    { shipTypeID: 44996, characterID: 8, isVictim: false, finalBlow: true },
    { shipTypeID: 90863, factionID: 500004, isVictim: false },
  ],
  victim: {
    shipTypeID: 638,
    characterID: 7,
    corporationID: 98000101,
    characterName: 'Vale Orin',
  },
  npc: false,
  zkb: { hash: `h${killID}`, totalValue: 264_323_134.09 },
  locationName: 'Stargate (Kedama)',
  ...more,
});

describe('fetchRelatedKills', () => {
  const fetchMock = vi.fn();
  const answer = (teamA: unknown, teamB: unknown = []) =>
    new Response(JSON.stringify({ summary: { teamA: { kills: teamA }, teamB: { kills: teamB } } }));

  beforeEach(() => {
    clearRelatedKillsCache();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('reads both sides’ kills with who died, who shot and where', async () => {
    fetchMock.mockResolvedValue(answer({ 1: raw(1) }, { 2: raw(2) }));
    const kills = await fetchRelatedKills(TAMA, AT);
    expect(kills?.map(({ killmailId }) => killmailId)).toEqual([1, 2]);
    expect(kills?.[0]).toEqual({
      killmailId: 1,
      hash: 'h1',
      time: AT,
      systemId: TAMA,
      victim: { characterId: 7, shipTypeId: 638, corporationId: 98000101 },
      victimName: 'Vale Orin',
      attackerIds: [8],
      locationName: 'Stargate (Kedama)',
    });
  });

  it('reads the same answer as battle kills: who was in which group, and the value', async () => {
    fetchMock.mockResolvedValue(answer({ 1: raw(1) }));
    expect(await fetchRelatedBattleKills(TAMA, AT)).toEqual([
      {
        killmailId: 1,
        hash: 'h1',
        time: AT,
        locationId: null,
        victim: { characterId: 7, shipTypeId: 638, corporationId: 98000101, allianceId: null },
        attackers: [{ characterId: 8, shipTypeId: 44996 }, { shipTypeId: 90863 }],
        value: 264_323_134.09,
      },
    ]);
    await fetchRelatedKills(TAMA, AT);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('leaves out NPC kills and malformed rows; an empty side is an empty list', async () => {
    fetchMock.mockResolvedValue(answer({ 1: raw(1, { npc: true }), 2: { killID: 2 }, 3: raw(3) }));
    expect((await fetchRelatedKills(TAMA, AT))?.map((kill) => kill.killmailId)).toEqual([3]);
  });

  it('asks once for every kill in the same system and hour', async () => {
    fetchMock.mockResolvedValue(answer([]));
    await fetchRelatedKills(TAMA, AT);
    await fetchRelatedKills(TAMA, AT + 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]![0]).toBe(
      'https://zkillboard.com/api/related/30002813/202612240100/'
    );
  });

  it('answers null, uncached, when zKillboard refuses or sends something else', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 429 }));
    expect(await fetchRelatedKills(TAMA, AT)).toBeNull();
    fetchMock.mockResolvedValueOnce(new Response('{"error":"x"}'));
    expect(await fetchRelatedKills(TAMA, AT)).toBeNull();
    fetchMock.mockResolvedValueOnce(answer([]));
    expect(await fetchRelatedKills(TAMA, AT)).toEqual([]);
  });

  it('links the battle page for the same system and hour', () => {
    expect(relatedKillsUrl(TAMA, AT)).toBe('https://zkillboard.com/related/30002813/202612240100/');
  });
});
