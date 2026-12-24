import { sum } from '@/engine/math';
import { isPodTypeId } from '@/engine/podTypes';
import type { RecentKill } from '@/engine/route/recentKills';
import { isNpcCorporation } from '../../../functions/src/npcCorporation';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';

export const BATTLE_GAP_MS = 20 * MINUTE_MS;
export const BATTLE_ANCHOR_REACH_MS = HOUR_MS;
export const MAX_SIDES = 3;

const AGAINST_WEIGHT = 4;
const THIRD_SIDE_MIN_PILOTS = 3;
const THIRD_SIDE_MIN_SHARE = 0.1;

export type BattleGroupKind = 'alliance' | 'corporation';

export interface LossTotals {
  ships: number;
  pods: number;
  isk: number;
}

export interface BattleGroup extends LossTotals {
  id: number;
  kind: BattleGroupKind;
  pilots: number;
}

export interface BattleHullPilot {
  characterId: number;
  finalBlows: number;
  losses: RecentKill[];
}

export interface BattleHull {
  shipTypeId: number | null;
  lost: number;
  isk: number;
  pilots: BattleHullPilot[];
}

export interface BattleSide extends LossTotals {
  groups: BattleGroup[];
  pilots: number;
}

export interface BattlePilotShip {
  shipTypeId: number;
  loss: RecentKill | null;
}

export interface BattlePilot {
  characterId: number;
  kills: number;
  finalBlows: number;
  ships: BattlePilotShip[];
}

export interface Battle {
  kills: readonly RecentKill[];
  from: number;
  to: number;
  sides: BattleSide[];
  others: BattleSide;
  isk: number;
  sideOf: ReadonlyMap<number, number>;
}

type Party = { corporationId?: number | null; allianceId?: number | null };

export function battleGroupId(party: Party | undefined): number | null {
  return party?.allianceId ?? party?.corporationId ?? null;
}

function attackerGroups(kill: RecentKill): Set<number> {
  return new Set(
    kill.attackers.flatMap((attacker) =>
      attacker.characterId === undefined ? [] : (battleGroupId(attacker) ?? [])
    )
  );
}

function linksOf({ victim, attackers }: RecentKill): number[] {
  return [victim, ...attackers.filter(({ characterId }) => characterId !== undefined)].flatMap(
    (party) => {
      const group = battleGroupId(party);
      return (group !== null && isNpcCorporation(group) ? party?.characterId : group) ?? [];
    }
  );
}

const playerKills = (kills: readonly RecentKill[]) =>
  kills.filter((kill) => attackerGroups(kill).size > 0);

export function findBattle(all: readonly RecentKill[], minute: number): RecentKill[] {
  const kills = playerKills(all);
  const distance = ({ time }: RecentKill) =>
    Math.max(0, minute - time, time - (minute + MINUTE_MS - 1));
  const anchor = [...kills].sort(
    (a, b) => distance(a) - distance(b) || (b.value ?? 0) - (a.value ?? 0)
  )[0];
  if (anchor === undefined || distance(anchor) > BATTLE_ANCHOR_REACH_MS) return [];
  return battleAround(anchor, linksByKill(kills));
}

type KillLinks = ReadonlyMap<RecentKill, readonly number[]>;

const linksByKill = (kills: readonly RecentKill[]): KillLinks =>
  new Map(kills.map((kill) => [kill, linksOf(kill)]));

function battleAround(anchor: RecentKill, groups: KillLinks): RecentKill[] {
  const left = new Set(groups.keys());
  left.delete(anchor);
  const found = [anchor];
  for (const kill of found) {
    const involved = new Set(groups.get(kill));
    for (const other of left) {
      if (Math.abs(other.time - kill.time) > BATTLE_GAP_MS) continue;
      if (!groups.get(other)!.some((id) => involved.has(id))) continue;
      left.delete(other);
      found.push(other);
    }
  }
  return found.sort((a, b) => a.time - b.time || a.killmailId - b.killmailId);
}

export function mainFightKill(
  all: readonly RecentKill[],
  from: number,
  span: number
): RecentKill | null {
  const kills = playerKills(all);
  const links = linksByKill(kills);
  const placed = new Set<RecentKill>();
  const fights: RecentKill[][] = [];
  for (const kill of kills) {
    if (kill.time < from || kill.time >= from + span || placed.has(kill)) continue;
    const battle = battleAround(kill, links);
    for (const found of battle) placed.add(found);
    fights.push(battle.filter(({ time }) => time >= from && time < from + span));
  }
  const isk = (fight: readonly RecentKill[]) => lossTotals(fight).isk;
  const main = fights.sort((a, b) => b.length - a.length || isk(b) - isk(a))[0];
  if (main === undefined) return null;
  const opensMain = ({ time }: RecentKill) =>
    findBattle(kills, time - (time % MINUTE_MS)).includes(main[0]!);
  return main.find(opensMain) ?? main[0]!;
}

function lossTotals(losses: readonly RecentKill[]): LossTotals {
  const pods = losses.filter((kill) => isPodTypeId(kill.victim?.shipTypeId)).length;
  return {
    ships: losses.length - pods,
    pods,
    isk: sum(losses.map((kill) => kill.value ?? 0)),
  };
}

export function battleHulls(
  kills: readonly RecentKill[],
  groupIds: ReadonlySet<number>
): BattleHull[] {
  const hulls = new Map<
    number | null,
    { lost: number; isk: number; pilots: Map<number, BattleHullPilot> }
  >();
  const shipless = new Map<number, number>();
  const hullOf = (shipTypeId: number | null) => {
    const hull = hulls.get(shipTypeId) ?? { lost: 0, isk: 0, pilots: new Map() };
    hulls.set(shipTypeId, hull);
    return hull;
  };
  const seat = (shipTypeId: number | null, characterId: number) => {
    const { pilots } = hullOf(shipTypeId);
    const pilot = pilots.get(characterId) ?? { characterId, finalBlows: 0, losses: [] };
    pilots.set(characterId, pilot);
    return pilot;
  };
  const inGroups = (party: Party | undefined) => {
    const id = battleGroupId(party);
    return id !== null && groupIds.has(id);
  };
  for (const kill of kills) {
    const { victim, attackers, value } = kill;
    if (victim?.shipTypeId != null && inGroups(victim)) {
      const hull = hullOf(victim.shipTypeId);
      hull.lost += 1;
      hull.isk += value ?? 0;
      if (victim.characterId != null) seat(victim.shipTypeId, victim.characterId).losses.push(kill);
    }
    for (const attacker of attackers) {
      const { characterId, shipTypeId, finalBlow } = attacker;
      if (characterId === undefined || !inGroups(attacker)) continue;
      if (shipTypeId === undefined) {
        shipless.set(characterId, (shipless.get(characterId) ?? 0) + (finalBlow ? 1 : 0));
      } else if (finalBlow) seat(shipTypeId, characterId).finalBlows += 1;
      else seat(shipTypeId, characterId);
    }
  }
  for (const [characterId, finalBlows] of shipless) {
    const seated = [...hulls.values()].find(({ pilots }) => pilots.has(characterId));
    (seated?.pilots.get(characterId) ?? seat(null, characterId)).finalBlows += finalBlows;
  }
  return [...hulls]
    .map(([shipTypeId, { lost, isk, pilots }]) => ({
      shipTypeId,
      lost,
      isk,
      pilots: [...pilots.values()].sort(
        (a, b) => b.finalBlows - a.finalBlows || b.losses.length - a.losses.length
      ),
    }))
    .sort(
      (a, b) =>
        Number(a.shipTypeId === null) - Number(b.shipTypeId === null) ||
        Number(isPodTypeId(a.shipTypeId)) - Number(isPodTypeId(b.shipTypeId)) ||
        b.isk - a.isk ||
        b.lost - a.lost ||
        b.pilots.length - a.pilots.length
    );
}

function battleGroups(kills: readonly RecentKill[]): Map<number, BattleGroup> {
  const members = new Map<
    number,
    { kind: BattleGroupKind; pilots: Set<number>; losses: RecentKill[] }
  >();
  const join = (party: Party & { characterId?: number | null }) => {
    const id = battleGroupId(party);
    if (id === null) return null;
    let entry = members.get(id);
    if (!entry) {
      const kind = party.allianceId == null ? 'corporation' : 'alliance';
      entry = { kind, pilots: new Set(), losses: [] };
      members.set(id, entry);
    }
    if (party.characterId != null) entry.pilots.add(party.characterId);
    return entry;
  };
  for (const kill of kills) {
    if (kill.victim) join(kill.victim)?.losses.push(kill);
    for (const attacker of kill.attackers) {
      if (attacker.characterId !== undefined) join(attacker);
    }
  }
  return new Map(
    [...members].map(([id, { kind, pilots, losses }]) => [
      id,
      { id, kind, pilots: pilots.size, ...lossTotals(losses) },
    ])
  );
}

class PairCounts {
  private readonly counts = new Map<number, Map<number, number>>();

  add(a: number, b: number): void {
    if (a === b) return;
    this.bump(a, b);
    this.bump(b, a);
  }

  of(a: number, b: number): number {
    return this.counts.get(a)?.get(b) ?? 0;
  }

  between(left: readonly number[], right: readonly number[]): number {
    return sum(left.flatMap((a) => right.map((b) => this.of(a, b))));
  }

  private bump(a: number, b: number): void {
    const row = this.counts.get(a) ?? new Map<number, number>();
    row.set(b, (row.get(b) ?? 0) + 1);
    this.counts.set(a, row);
  }
}

function mostOf<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  let best: T | undefined;
  let top = 0;
  for (const item of items) {
    const value = score(item);
    if (value > top) [best, top] = [item, value];
  }
  return best;
}

function pairsOf<T>(items: readonly T[]): [T, T][] {
  return items.flatMap((a, i) => items.slice(i + 1).map((b): [T, T] => [a, b]));
}

function mergeFriends(
  ids: readonly number[],
  together: PairCounts,
  against: PairCounts
): number[][] {
  const teams = ids.map((id) => [id]);
  const scores = ids.map((a) =>
    ids.map((b) => together.of(a, b) - AGAINST_WEIGHT * against.of(a, b))
  );
  for (;;) {
    let top = 0;
    let pair: [number, number] | null = null;
    for (let a = 0; a < teams.length; a += 1) {
      for (let b = a + 1; b < teams.length; b += 1) {
        const score = scores[a]![b]!;
        if (score > top) [top, pair] = [score, [a, b]];
      }
    }
    if (pair === null) return teams;
    const [into, from] = pair;
    teams[into]!.push(...teams[from]!);
    scores.forEach((row, team) => {
      row[into]! += row[from]!;
      if (team !== into) scores[into]![team] = row[into]!;
    });
    teams.splice(from, 1);
    scores.splice(from, 1);
    for (const row of scores) row.splice(from, 1);
  }
}

export function findSides(kills: readonly RecentKill[]): number[][] {
  const groups = battleGroups(kills);
  const together = new PairCounts();
  const against = new PairCounts();
  for (const kill of kills) {
    const attackers = [...attackerGroups(kill)];
    for (const [a, b] of pairsOf(attackers)) together.add(a, b);
    const victim = battleGroupId(kill.victim);
    if (victim !== null) for (const attacker of attackers) against.add(attacker, victim);
  }
  const pilotsOf = (team: readonly number[]) => sum(team.map((id) => groups.get(id)!.pilots));
  const byPilots = (a: readonly number[], b: readonly number[]) => pilotsOf(b) - pilotsOf(a);

  const teams = mergeFriends([...groups.keys()], together, against).sort(byPilots);
  const main = mostOf(
    pairsOf(teams).filter(([a, b]) => against.between(a, b) > 0),
    (pair) => pilotsOf(pair.flat())
  );
  if (main === undefined) return teams.slice(0, 1);

  const [first, second] = main;
  let unplaced = teams.filter((team) => team !== first && team !== second);
  for (;;) {
    const joins = unplaced.flatMap((team): [side: number[], team: number[]][] => {
      const foughtFirst = against.between(team, first) > 0;
      const foughtSecond = against.between(team, second) > 0;
      return foughtFirst === foughtSecond ? [] : [[foughtFirst ? second : first, team]];
    });
    if (joins.length === 0) break;
    for (const [side, team] of joins) side.push(...team);
    const placed = new Set(joins.map(([, team]) => team));
    unplaced = unplaced.filter((team) => !placed.has(team));
  }

  const total = pilotsOf([...groups.keys()]);
  const third = unplaced.find(
    (team) => against.between(team, first) > 0 && against.between(team, second) > 0
  );
  const thirdIsASide =
    third !== undefined &&
    pilotsOf(third) >= Math.max(THIRD_SIDE_MIN_PILOTS, total * THIRD_SIDE_MIN_SHARE);
  return [first, second, ...(thirdIsASide ? [third] : [])].sort(byPilots);
}

export function buildBattle(
  kills: readonly RecentKill[],
  chosen: readonly (readonly number[])[] = findSides(kills)
): Battle | null {
  if (kills.length === 0) return null;
  const groups = battleGroups(kills);
  const sideOf = new Map<number, number>();
  const sideIds = chosen
    .slice(0, MAX_SIDES)
    .map((ids) => ids.filter((id) => groups.has(id)))
    .filter((ids) => ids.length > 0);
  sideIds.forEach((ids, side) => {
    for (const id of ids) if (!sideOf.has(id)) sideOf.set(id, side);
  });

  const sideWith = (side: number | undefined): BattleSide => {
    const members = [...groups.values()]
      .filter(({ id }) => sideOf.get(id) === side)
      .sort((a, b) => b.pilots - a.pilots || b.isk - a.isk);
    const losses = kills.filter((kill) => {
      const id = battleGroupId(kill.victim);
      return (id === null ? undefined : sideOf.get(id)) === side;
    });
    return {
      groups: members,
      pilots: sum(members.map(({ pilots }) => pilots)),
      ...lossTotals(losses),
    };
  };
  const times = kills.map(({ time }) => time);
  return {
    kills,
    from: Math.min(...times),
    to: Math.max(...times),
    sides: sideIds.map((_, side) => sideWith(side)),
    others: sideWith(undefined),
    isk: sum(kills.map(({ value }) => value ?? 0)),
    sideOf,
  };
}

export function battlePilots(kills: readonly RecentKill[], groupId: number): BattlePilot[] {
  const seen = new Map<
    number,
    { kills: number; finalBlows: number; iskLost: number; flown: Set<number>; losses: RecentKill[] }
  >();
  const pilotOf = (characterId: number) => {
    const pilot = seen.get(characterId) ?? {
      kills: 0,
      finalBlows: 0,
      iskLost: 0,
      flown: new Set(),
      losses: [],
    };
    seen.set(characterId, pilot);
    return pilot;
  };
  for (const kill of kills) {
    const { victim, attackers } = kill;
    if (victim?.characterId != null && battleGroupId(victim) === groupId) {
      const pilot = pilotOf(victim.characterId);
      pilot.losses.push(kill);
      pilot.iskLost += kill.value ?? 0;
    }
    for (const attacker of attackers) {
      if (attacker.characterId === undefined || battleGroupId(attacker) !== groupId) continue;
      const pilot = pilotOf(attacker.characterId);
      pilot.kills += 1;
      if (attacker.finalBlow) pilot.finalBlows += 1;
      if (attacker.shipTypeId !== undefined) pilot.flown.add(attacker.shipTypeId);
    }
  }
  return [...seen]
    .sort(
      ([, a], [, b]) => b.kills - a.kills || b.finalBlows - a.finalBlows || b.iskLost - a.iskLost
    )
    .map(([characterId, { kills: killed, finalBlows, flown, losses }]) => ({
      characterId,
      kills: killed,
      finalBlows,
      ships: shipsOf(flown, losses),
    }));
}

function shipsOf(flown: ReadonlySet<number>, losses: readonly RecentKill[]): BattlePilotShip[] {
  const lost = losses.flatMap((loss) =>
    loss.victim?.shipTypeId == null ? [] : [{ shipTypeId: loss.victim.shipTypeId, loss }]
  );
  const kept = [...flown]
    .filter((shipTypeId) => !lost.some((ship) => ship.shipTypeId === shipTypeId))
    .map((shipTypeId) => ({ shipTypeId, loss: null }));
  return [...lost, ...kept].sort(
    (a, b) => Number(isPodTypeId(a.shipTypeId)) - Number(isPodTypeId(b.shipTypeId))
  );
}
