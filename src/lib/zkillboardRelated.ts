import { isId, isRecord } from '@/engine/guards';
import type { NearbyKill } from '@/engine/losses/killStory';
import { MINUTE_MS } from '@/lib/age';
import { createTtlCache } from '@/lib/ttlCache';
import { zkillJson } from '@/lib/zkillboard';

const cache = createTtlCache<NearbyKill[]>({ ttlMs: 10 * MINUTE_MS, max: 60 });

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

function parseKill(entry: unknown, systemId: number): NearbyKill | null {
  if (!isRecord(entry) || !isId(entry.killID) || entry.npc === true) return null;
  const { victim, involved } = entry;
  const time = timeOf(entry.dttm);
  if (!isRecord(victim) || !Number.isFinite(time)) return null;
  const zkb = isRecord(entry.zkb) ? entry.zkb : {};
  const pilots = Array.isArray(involved) ? involved.filter(isRecord) : [];
  return {
    killmailId: entry.killID,
    ...(typeof zkb.hash === 'string' ? { hash: zkb.hash } : {}),
    time,
    systemId,
    victim: {
      characterId: idOrNull(victim.characterID),
      shipTypeId: idOrNull(victim.shipTypeID),
      corporationId: idOrNull(victim.corporationID),
    },
    victimName: textOrNull(victim.characterName),
    attackerIds: pilots.flatMap((pilot) =>
      pilot.isVictim === true ? [] : (idOrNull(pilot.characterID) ?? [])
    ),
    value: typeof zkb.totalValue === 'number' ? zkb.totalValue : null,
    locationName: textOrNull(entry.locationName),
  };
}

function parseRelated(body: unknown, systemId: number): NearbyKill[] | null {
  const summary = isRecord(body) ? body.summary : null;
  if (!isRecord(summary)) return null;
  return [summary.teamA, summary.teamB].flatMap((team) =>
    isRecord(team) && isRecord(team.kills)
      ? Object.values(team.kills).flatMap((entry) => parseKill(entry, systemId) ?? [])
      : []
  );
}

export function fetchRelatedKills(systemId: number, time: number): Promise<NearbyKill[] | null> {
  const path = relatedPath(systemId, time);
  return cache.get(path, async () => {
    const result = await zkillJson(`https://zkillboard.com/api/${path}`);
    return result.ok ? parseRelated(result.body, systemId) : null;
  });
}

export function clearRelatedKillsCache(): void {
  cache.clear();
}
