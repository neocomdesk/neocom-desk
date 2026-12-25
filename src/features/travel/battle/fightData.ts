import { postUniverseIds } from '@/esi/endpoints';
import { pilotFights, type PilotFight } from '@/engine/losses/pilotFights';
import { isPlainRecord } from '@/engine/guards';
import { R2_SNAPSHOT_ORIGIN } from '@/features/contractSearch/r2OfferSnapshot';
import { fetchWithTimeout } from '@/lib/fetchWithTimeout';
import { DAY_MS } from '@/lib/age';
import { loadSolarSystemsByName } from '@/sde/solarSystems';
import {
  FIGHTS_R2_KEY,
  findFights,
  type Fight,
  type FightList,
} from '../../../../functions/src/fights';
import type { KillIndexKind } from '../../../../functions/src/killIndexKeys';
import { readKillIndex } from '../killIndex';
import { readStoredKillsBetween } from '../killStore';

export const SYSTEM_SEARCH_DAYS = 7;
const SYSTEM_FIGHT_FLOOR = { kills: 2, pilots: 2 };
const OWN_FIGHTS_LISTED = 25;

export async function loadFightList(): Promise<FightList | null> {
  const response = await fetchWithTimeout(`${R2_SNAPSHOT_ORIGIN}/${FIGHTS_R2_KEY}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${FIGHTS_R2_KEY}: ${response.status}`);
  const body: unknown = await response.json();
  if (!isPlainRecord(body) || typeof body.completeAt !== 'number' || !Array.isArray(body.fights))
    throw new Error(`${FIGHTS_R2_KEY}: not a fight list`);
  return body as unknown as FightList;
}

export interface OwnFightList {
  fights: PilotFight[];
  through: string | null;
}

export async function loadOwnFights(characterIds: readonly number[]): Promise<OwnFightList> {
  const reads = await Promise.all(characterIds.map((id) => readKillIndex('pilots', id)));
  return {
    fights: pilotFights(reads.flatMap((read) => read?.entry ?? [])).slice(0, OWN_FIGHTS_LISTED),
    through: reads.find((read) => read !== null)?.through ?? null,
  };
}

export type FightSearch =
  | { kind: 'system'; name: string; fights: Fight[] }
  | { kind: 'entity'; name: string; through: string; fights: PilotFight[] }
  | { kind: 'unknown' };

async function searchSystem(
  system: { id: number; regionId: number; name: string },
  now: number
): Promise<FightSearch> {
  const stored = await readStoredKillsBetween(system, now - SYSTEM_SEARCH_DAYS * DAY_MS, now, now);
  if (stored === null) throw new Error('Kill store unreadable');
  const kills = stored.kills.map((kill) => ({ ...kill, systemId: system.id }));
  return { kind: 'system', name: system.name, fights: findFights(kills, SYSTEM_FIGHT_FLOOR) };
}

export async function searchFights(query: string): Promise<FightSearch> {
  const system = (await loadSolarSystemsByName())?.get(query.toLowerCase());
  if (system) return searchSystem(system, Date.now());
  const ids = await postUniverseIds([query]);
  const matches: [KillIndexKind, { id: number; name: string } | undefined][] = [
    ['pilots', ids.characters?.[0]],
    ['corporations', ids.corporations?.[0]],
    ['alliances', ids.alliances?.[0]],
  ];
  const match = matches.find(([, entry]) => entry !== undefined);
  if (match === undefined) return { kind: 'unknown' };
  const [kind, entity] = match as [KillIndexKind, { id: number; name: string }];
  const read = await readKillIndex(kind, entity.id);
  if (read === null) throw new Error('Kill index unreadable');
  return {
    kind: 'entity',
    name: entity.name,
    through: read.through,
    fights: pilotFights([read.entry]).slice(0, OWN_FIGHTS_LISTED),
  };
}
