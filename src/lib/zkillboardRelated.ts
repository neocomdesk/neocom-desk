import { isId, isRecord } from '@/engine/guards';
import type { NearbyKill } from '@/engine/losses/killStory';
import type { RecentKill } from '@/engine/route/recentKills';
import { MINUTE_MS } from '@/lib/age';
import { createTtlCache } from '@/lib/ttlCache';
import { zkillJson } from '@/lib/zkillboard';

interface RelatedKill {
  nearby: NearbyKill;
  recent: RecentKill;
}

const cache = createTtlCache<RelatedKill[]>({ ttlMs: 10 * MINUTE_MS, max: 60 });

function relatedPath(systemId: number, time: number): string {
  const hour = new Date(time).toISOString().slice(0, 13).replace(/\D/g, '');
  return `related/${systemId}/${hour}00/`;
}

export function relatedKillsUrl(systemId: number, time: number): string {
  return `https://zkillboard.com/${relatedPath(systemId, time)}`;
}

function timeOf(value: unknown): number {
  const date = isRecord(value) ? value.$date : null;
  return isRecord(date) ? Number(date.$numberLong) : Number.NaN;
}

const idOrNull = (value: unknown) => (isId(value) ? value : null);
const textOrNull = (value: unknown) => (typeof value === 'string' && value !== '' ? value : null);

function parseKill(entry: unknown, systemId: number): RelatedKill | null {
  if (!isRecord(entry) || !isId(entry.killID) || entry.npc === true) return null;
  const { victim, involved } = entry;
  const time = timeOf(entry.dttm);
  if (!isRecord(victim) || !Number.isFinite(time)) return null;
  const zkb = isRecord(entry.zkb) ? entry.zkb : {};
  const attackers = (Array.isArray(involved) ? involved.filter(isRecord) : []).filter(
    (pilot) => pilot.isVictim !== true
  );
  const shared = {
    killmailId: entry.killID,
    ...(typeof zkb.hash === 'string' ? { hash: zkb.hash } : {}),
    time,
  };
  const lost = {
    characterId: idOrNull(victim.characterID),
    shipTypeId: idOrNull(victim.shipTypeID),
    corporationId: idOrNull(victim.corporationID),
  };
  return {
    nearby: {
      ...shared,
      systemId,
      victim: lost,
      victimName: textOrNull(victim.characterName),
      attackerIds: attackers.flatMap((pilot) => idOrNull(pilot.characterID) ?? []),
      locationName: textOrNull(entry.locationName),
    },
    recent: {
      ...shared,
      locationId: null,
      victim: { ...lost, allianceId: idOrNull(victim.allianceID) },
      attackers: attackers.map((pilot) => ({
        ...(isId(pilot.characterID) ? { characterId: pilot.characterID } : {}),
        ...(isId(pilot.corporationID) ? { corporationId: pilot.corporationID } : {}),
        ...(isId(pilot.allianceID) ? { allianceId: pilot.allianceID } : {}),
        ...(isId(pilot.shipTypeID) ? { shipTypeId: pilot.shipTypeID } : {}),
      })),
      value: typeof zkb.totalValue === 'number' ? zkb.totalValue : null,
    },
  };
}

function parseRelated(body: unknown, systemId: number): RelatedKill[] | null {
  const summary = isRecord(body) ? body.summary : null;
  if (!isRecord(summary)) return null;
  return [summary.teamA, summary.teamB].flatMap((team) =>
    isRecord(team) && isRecord(team.kills)
      ? Object.values(team.kills).flatMap((entry) => parseKill(entry, systemId) ?? [])
      : []
  );
}

function readRelated(systemId: number, time: number): Promise<RelatedKill[] | null> {
  const path = relatedPath(systemId, time);
  return cache.get(path, async () => {
    const result = await zkillJson(`https://zkillboard.com/api/${path}`);
    return result.ok ? parseRelated(result.body, systemId) : null;
  });
}

export async function fetchRelatedKills(
  systemId: number,
  time: number
): Promise<NearbyKill[] | null> {
  const related = await readRelated(systemId, time);
  return related && related.map(({ nearby }) => nearby);
}

export async function fetchRelatedBattleKills(
  systemId: number,
  time: number
): Promise<RecentKill[] | null> {
  const related = await readRelated(systemId, time);
  return related && related.map(({ recent }) => recent);
}

export function clearRelatedKillsCache(): void {
  cache.clear();
}
