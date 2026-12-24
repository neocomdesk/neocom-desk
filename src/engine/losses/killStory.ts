import { groupVictimKills } from '@/engine/route/recentKills';
import { MINUTE_MS } from '@/lib/age';
import { isNpcCorporation } from '../../../functions/src/npcCorporation';

export const STORY_WINDOW_MS = 60 * MINUTE_MS;

export interface NearbyKill {
  killmailId: number;
  hash?: string;
  time: number;
  systemId: number;
  victim: { characterId: number | null; shipTypeId: number | null; corporationId: number | null };
  victimName: string | null;
  attackerIds: readonly number[];
  value: number | null;
  locationName: string | null;
}

export type KillTie = 'attackerLost' | 'victimScored' | 'sameAttackers' | 'corpmateLost';

export interface KillStoryRow {
  kill: NearbyKill;
  isSubject: boolean;
  pods: number;
  minutes: number;
  value: number | null;
  tie: KillTie | null;
}

export interface KillStory {
  rows: KillStoryRow[];
  more: number;
  kills: number;
  value: number | null;
  countBySystem: ReadonlyMap<number, number>;
}

function sumValues(kills: readonly NearbyKill[]): number | null {
  const values = kills.flatMap(({ value }) => value ?? []);
  return values.length === 0 ? null : values.reduce((total, value) => total + value, 0);
}

function tieBetween(subject: NearbyKill, other: NearbyKill): KillTie | null {
  const { characterId } = other.victim;
  if (characterId !== null && subject.attackerIds.includes(characterId)) return 'attackerLost';
  if (subject.victim.characterId !== null && other.attackerIds.includes(subject.victim.characterId))
    return 'victimScored';
  const pilots = new Set(subject.attackerIds);
  const others = new Set(other.attackerIds);
  const shared = [...others].filter((id) => pilots.has(id)).length;
  if (shared > 0 && shared >= Math.min(2, pilots.size, others.size)) return 'sameAttackers';
  const { corporationId } = subject.victim;
  return corporationId !== null &&
    !isNpcCorporation(corporationId) &&
    corporationId === other.victim.corporationId
    ? 'corpmateLost'
    : null;
}

export function buildKillStory(
  subject: NearbyKill,
  nearby: readonly NearbyKill[],
  { maxRows }: { maxRows: number }
): KillStory {
  const byId = new Map([[subject.killmailId, subject]]);
  for (const kill of nearby) {
    if (Math.abs(kill.time - subject.time) <= STORY_WINDOW_MS) byId.set(kill.killmailId, kill);
  }
  const kills = [...byId.values()];
  const countBySystem = new Map<number, number>();
  for (const { systemId } of kills) {
    countBySystem.set(systemId, (countBySystem.get(systemId) ?? 0) + 1);
  }

  const rows = groupVictimKills(kills).map((group): KillStoryRow => {
    const [kill, ...pods] = group;
    const isSubject = group.some(({ killmailId }) => killmailId === subject.killmailId);
    const ties = isSubject ? [] : group.flatMap((entry) => tieBetween(subject, entry) ?? []);
    return {
      kill,
      isSubject,
      pods: pods.length,
      minutes: Math.round((kill.time - subject.time) / MINUTE_MS),
      value: sumValues(group),
      tie: ties[0] ?? null,
    };
  });
  const rank = (row: KillStoryRow) => (row.isSubject ? 0 : row.tie !== null ? 1 : 2);
  const shown = [...rows]
    .sort((a, b) => rank(a) - rank(b) || Math.abs(a.minutes) - Math.abs(b.minutes))
    .slice(0, maxRows)
    .sort((a, b) => a.kill.time - b.kill.time || a.kill.killmailId - b.kill.killmailId);

  return {
    rows: shown,
    more: rows.length - shown.length,
    kills: kills.length,
    value: sumValues(kills),
    countBySystem,
  };
}
