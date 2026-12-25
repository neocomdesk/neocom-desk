import { KILL_STORE_R2_PREFIX } from './killStoreKeys.js';
import { isNpcCorporation } from './npcCorporation.js';
import { isPodTypeId } from './podTypes.js';
import { DAY_MS, MINUTE_MS } from './timeConstants.js';

export const BATTLE_GAP_MS = 20 * MINUTE_MS;
export const FIGHTS_R2_KEY = `${KILL_STORE_R2_PREFIX}fights.json`;
export const FIGHTS_KEPT_MS = 7 * DAY_MS;
export const FIGHT_FLOOR = { kills: 5, pilots: 6 };
const GROUPS_LISTED = 4;

export interface FightParty {
  characterId?: number | null;
  corporationId?: number | null;
  allianceId?: number | null;
  shipTypeId?: number | null;
}

export interface FightKill {
  killmailId: number;
  time: number;
  systemId: number;
  value?: number | null;
  victim?: FightParty;
  attackers: readonly FightParty[];
}

export type FightGroup = [id: number, isAlliance: 0 | 1, pilots: number];

export interface Fight {
  systemId: number;
  at: number;
  from: number;
  to: number;
  ships: number;
  pods: number;
  isk: number;
  pilots: number;
  groups: FightGroup[];
}

export interface FightList {
  completeAt: number;
  fights: Fight[];
}

export function fightGroupId(party: FightParty | undefined): number | null {
  return party?.allianceId ?? party?.corporationId ?? null;
}

export function linkIdsOf({
  victim,
  attackers,
}: {
  victim?: FightParty;
  attackers: readonly FightParty[];
}): number[] {
  return [victim, ...attackers.filter(({ characterId }) => characterId != null)].flatMap(
    (party) => {
      const group = fightGroupId(party);
      return (group !== null && isNpcCorporation(group) ? party?.characterId : group) ?? [];
    }
  );
}

export function battleAround<Kill extends { time: number }>(
  anchor: Kill,
  links: ReadonlyMap<Kill, readonly number[]>
): Kill[] {
  const left = new Set(links.keys());
  left.delete(anchor);
  const found = [anchor];
  for (const kill of found) {
    const involved = new Set(links.get(kill));
    for (const other of left) {
      if (Math.abs(other.time - kill.time) > BATTLE_GAP_MS) continue;
      if (!links.get(other)!.some((id) => involved.has(id))) continue;
      left.delete(other);
      found.push(other);
    }
  }
  return found;
}

function summarise(kills: readonly FightKill[]): Fight {
  const groups = new Map<number, { isAlliance: 0 | 1; pilots: Set<number> }>();
  const pilots = new Set<number>();
  let pods = 0;
  let isk = 0;
  let from = Infinity;
  let to = 0;
  let anchor = kills[0]!;
  for (const kill of kills) {
    for (const party of [kill.victim, ...kill.attackers]) {
      const id = fightGroupId(party);
      if (party?.characterId == null || id === null) continue;
      pilots.add(party.characterId);
      const group = groups.get(id) ?? {
        isAlliance: party.allianceId == null ? 0 : 1,
        pilots: new Set<number>(),
      };
      group.pilots.add(party.characterId);
      groups.set(id, group);
    }
    if (isPodTypeId(kill.victim?.shipTypeId)) pods += 1;
    isk += kill.value ?? 0;
    from = Math.min(from, kill.time);
    to = Math.max(to, kill.time);
    if ((kill.value ?? 0) > (anchor.value ?? 0)) anchor = kill;
  }
  return {
    systemId: anchor.systemId,
    at: anchor.time - (anchor.time % MINUTE_MS),
    from,
    to,
    ships: kills.length - pods,
    pods,
    isk,
    pilots: pilots.size,
    groups: [...groups]
      .map(([id, group]): FightGroup => [id, group.isAlliance, group.pilots.size])
      .sort((a, b) => b[2] - a[2] || a[0] - b[0])
      .slice(0, GROUPS_LISTED),
  };
}

export function findFights(
  kills: readonly FightKill[],
  floor: { kills: number; pilots: number } = FIGHT_FLOOR
): Fight[] {
  const bySystem = new Map<number, FightKill[]>();
  for (const kill of kills) {
    if (!kill.attackers.some(({ characterId }) => characterId != null)) continue;
    const list = bySystem.get(kill.systemId);
    if (list) list.push(kill);
    else bySystem.set(kill.systemId, [kill]);
  }
  const fights: Fight[] = [];
  for (const here of bySystem.values()) {
    if (here.length < floor.kills) continue;
    const links = new Map(here.map((kill) => [kill, linkIdsOf(kill)]));
    while (links.size > 0) {
      const found = battleAround(links.keys().next().value!, links);
      for (const kill of found) links.delete(kill);
      if (found.length < floor.kills) continue;
      const fight = summarise(found);
      if (fight.pilots >= floor.pilots) fights.push(fight);
    }
  }
  return fights.sort((a, b) => b.to - a.to);
}

const overlaps = (a: Fight, b: Fight) =>
  a.systemId === b.systemId &&
  a.from <= b.to + BATTLE_GAP_MS &&
  b.from <= a.to + BATTLE_GAP_MS &&
  a.groups.some(([id]) => b.groups.some(([other]) => other === id));

const grown = (old: Fight, tail: Fight): Fight => ({
  ...old,
  to: Math.max(old.to, tail.to),
  ships: Math.max(old.ships, tail.ships),
  pods: Math.max(old.pods, tail.pods),
  isk: Math.max(old.isk, tail.isk),
  pilots: Math.max(old.pilots, tail.pilots),
});

export function mergeFights(
  previous: readonly Fight[],
  fresh: readonly Fight[],
  windowStart: number
): Fight[] {
  const settled = previous.filter(
    (fight) => fight.from < windowStart && fight.to >= windowStart - FIGHTS_KEPT_MS
  );
  const added: Fight[] = [];
  for (const fight of fresh) {
    const index = settled.findIndex((old) => overlaps(old, fight));
    if (index === -1) added.push(fight);
    else settled[index] = grown(settled[index]!, fight);
  }
  return [...added, ...settled].sort((a, b) => b.to - a.to);
}
