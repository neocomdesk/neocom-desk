import { EMPIRE_FACTION_IDS, empireFactionOf, type EmpireFaction } from '@/engine/empireFactions';
import { DAY_MS } from '@/lib/age';
import { clamp } from '@/engine/math';
import type { FwSystemState } from '@/engine/starMap/fwNearest';
import type { StarMapModel } from '@/engine/starMap/model';
import type { WarfareChange, WarfareDay } from './warfareDoc';

export type Warzone = 'amarr-minmatar' | 'caldari-gallente';
export type WarSides = readonly [EmpireFaction, EmpireFaction];

export const WARZONE_SIDES: Record<Warzone, WarSides> = {
  'amarr-minmatar': ['amarr', 'minmatar'],
  'caldari-gallente': ['caldari', 'gallente'],
};

export type WarZonePosition = 'front' | 'command' | 'rear';

export interface WarRow extends FwSystemState {
  id: number;
  name: string;
  security: number;
  region: string;
  position: WarZonePosition;
  change: WarfareChange | null;
}

export const HOT_CONTESTED = 25;

export const isHot = (row: FwSystemState) => row.vulnerable || row.contested >= HOT_CONTESTED;

export const capturePressure = (row: FwSystemState) => (row.vulnerable ? 101 : row.contested);

export const shownContested = (row: FwSystemState) => Math.min(99, row.contested);

export function captureQuarters(percent: number): 0 | 1 | 2 | 3 {
  return clamp(Math.floor(percent / 25), 0, 3) as 0 | 1 | 2 | 3;
}

export function warRows(
  systems: ReadonlyMap<number, FwSystemState>,
  sides: WarSides,
  model: StarMapModel,
  changes: ReadonlyMap<number, WarfareChange> | null
): WarRow[] {
  const inWar = new Map([...systems].filter(([, s]) => sides.includes(s.faction)));
  const holder = (id: number) => inWar.get(id)?.faction;
  const near = (id: number) => model.neighbours.get(id) ?? [];
  const ownerOf = (id: number) => {
    if (systems.has(id)) return holder(id);
    const regionId = model.byId.get(id)?.regionId;
    const owner = empireFactionOf(regionId === undefined ? null : model.regionFactionId(regionId));
    return owner !== null && sides.includes(owner) ? owner : undefined;
  };
  const front = new Set(
    [...inWar.keys()].filter((id) =>
      near(id).some((n) => ownerOf(n) !== undefined && ownerOf(n) !== holder(id))
    )
  );
  const positionOf = (id: number): WarZonePosition => {
    if (front.has(id)) return 'front';
    return near(id).some((n) => front.has(n) && holder(n) === holder(id)) ? 'command' : 'rear';
  };
  return [...inWar]
    .flatMap(([id, state]) => {
      const system = model.byId.get(id);
      if (!system) return [];
      return [
        {
          ...state,
          id,
          name: system.name,
          security: system.security,
          region: model.regionName(system.regionId),
          position: positionOf(id),
          change: changes?.get(id) ?? null,
        },
      ];
    })
    .sort((a, b) => capturePressure(b) - capturePressure(a) || a.name.localeCompare(b.name));
}

export function heldCount(
  systems: ReadonlyMap<number, FwSystemState>,
  faction: EmpireFaction
): number {
  let held = 0;
  for (const s of systems.values()) if (s.faction === faction) held += 1;
  return held;
}

export interface HeldHistory {
  faction: EmpireFaction;
  points: { date: string; day: number; held: number }[];
  change: number;
}

export const HISTORY_DAYS = 30;

const dayNumber = (date: string) => Date.parse(date) / DAY_MS;

export function heldHistory(days: readonly WarfareDay[], sides: WarSides): HeldHistory | null {
  const known = days.filter((day) => sides.some((s) => day.held.has(EMPIRE_FACTION_IDS[s])));
  const latest = known.at(-1);
  if (!latest) return null;
  const from = dayNumber(latest.date) - HISTORY_DAYS + 1;
  const shown = known.filter((day) => dayNumber(day.date) >= from);
  const start = dayNumber(shown[0].date);
  const heldOn = (day: WarfareDay, faction: EmpireFaction) =>
    day.held.get(EMPIRE_FACTION_IDS[faction]) ?? 0;
  const faction = heldOn(latest, sides[1]) > heldOn(latest, sides[0]) ? sides[1] : sides[0];
  const points = shown.map((day) => ({
    date: day.date,
    day: dayNumber(day.date) - start,
    held: heldOn(day, faction),
  }));
  return { faction, points, change: points[points.length - 1].held - points[0].held };
}
