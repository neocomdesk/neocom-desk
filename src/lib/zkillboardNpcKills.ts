import type { NpcKill } from '@/engine/starMap/gameEvents';
import { MINUTE_MS } from '@/lib/age';
import { createTtlCache } from '@/lib/ttlCache';
import { parsePilotKillmails, timeOf, zkillJson } from '@/lib/zkillboard';

export const NPC_KILLS_PAGE_SIZE = 200;
export const NPC_KILLS_MAX_PAGES = 5;
export const NPC_KILLS_CACHE_MS = 5 * MINUTE_MS;

export interface NpcKillFeed {
  kills: NpcKill[];
  fetchedAt: Date;
}

const fresh = createTtlCache<NpcKillFeed>({ ttlMs: NPC_KILLS_CACHE_MS, max: 5 });
const lastGood = new Map<string, NpcKillFeed>();

function parseNpcKills(body: readonly unknown[]): NpcKill[] {
  return parsePilotKillmails(body, 'kill').flatMap((entry): NpcKill[] => {
    const systemId = entry.detail?.systemId ?? null;
    const time = timeOf(entry);
    if (systemId === null || Number.isNaN(time)) return [];
    const attackerTypeIds = (entry.detail?.attackers ?? []).flatMap((a) => a.shipTypeId ?? []);
    return [{ killmailId: entry.killmailId, systemId, time, attackerTypeIds }];
  });
}

async function readNpcKills(
  corporationId: number,
  pastSeconds: number
): Promise<NpcKillFeed | null> {
  const kills: NpcKill[] = [];
  for (let page = 1; page <= NPC_KILLS_MAX_PAGES; page += 1) {
    const suffix = page === 1 ? '' : `page/${page}/`;
    const result = await zkillJson(
      `https://zkillboard.com/api/kills/corporationID/${corporationId}/pastSeconds/${pastSeconds}/${suffix}`
    );
    if (!result.ok || !Array.isArray(result.body)) return null;
    kills.push(...parseNpcKills(result.body));
    if (result.body.length < NPC_KILLS_PAGE_SIZE) return { kills, fetchedAt: new Date() };
  }
  return null;
}

export async function fetchNpcCorporationKills(
  corporationId: number,
  pastSeconds: number
): Promise<NpcKillFeed | null> {
  const key = `${corporationId}:${pastSeconds}`;
  const feed = await fresh.get(key, () => readNpcKills(corporationId, pastSeconds));
  if (feed === null) return lastGood.get(key) ?? null;
  lastGood.set(key, feed);
  return feed;
}

export function clearNpcKillsCache(): void {
  fresh.clear();
  lastGood.clear();
}
