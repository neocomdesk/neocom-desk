import { isFiniteNumber, isId, isRecord } from './guards.js';

export const FW_HISTORY_DAYS = 90;
const HOUR_MS = 3_600_000;
const CHANGE_WINDOW_MS = 24 * HOUR_MS;
const CHANGE_MIN_AGE_MS = 23 * HOUR_MS;
const KEEP_HOURS_MS = 25 * HOUR_MS;

export type WarSystems = Record<string, [occupier: number, contested: number]>;

export interface InsurgencySystemSnapshot {
  id: number;
  corruption: number;
  corruptionPercent: number;
  suppression: number;
  suppressionPercent: number;
}

export interface InsurgencySnapshot {
  pirateFactionId: number;
  baseSystemId: number;
  corruptionNeeded: number;
  suppressionNeeded: number;
  systems: InsurgencySystemSnapshot[];
}

export interface HeldDay {
  date: string;
  held: Record<string, number>;
}

export interface FactionWarfareState {
  hours: { at: number; systems: WarSystems }[];
  days: HeldDay[];
  insurgencies: { updatedAt: number; active: InsurgencySnapshot[] } | null;
}

export interface FactionWarfareDoc {
  updatedAt: number;
  changes: Record<string, number | 'captured'> | null;
  days: HeldDay[];
  insurgencies: FactionWarfareState['insurgencies'];
}

const tenth = (value: number) => Math.round(value * 10) / 10;

export function parseWarSystems(body: unknown): WarSystems | null {
  if (!Array.isArray(body)) return null;
  const systems: WarSystems = {};
  for (const row of body) {
    if (!isRecord(row) || !isId(row.solar_system_id) || !isId(row.occupier_faction_id)) continue;
    const { victory_points: points, victory_points_threshold: threshold } = row;
    if (!isFiniteNumber(points) || !isFiniteNumber(threshold) || threshold <= 0) continue;
    systems[row.solar_system_id] = [row.occupier_faction_id, tenth((points / threshold) * 100)];
  }
  return Object.keys(systems).length > 0 ? systems : null;
}

export function parseInsurgencies(body: unknown): InsurgencySnapshot[] | null {
  if (!Array.isArray(body)) return null;
  return body.flatMap((campaign): InsurgencySnapshot[] => {
    if (!isRecord(campaign) || campaign.state !== 'ACTIVE') return [];
    const {
      pirateFactionId,
      corruptionThresHold,
      suppressionThresHold,
      originSolarSystem,
      insurgencies,
    } = campaign;
    if (
      !isId(pirateFactionId) ||
      !isFiniteNumber(corruptionThresHold) ||
      !isFiniteNumber(suppressionThresHold) ||
      !isRecord(originSolarSystem) ||
      !isId(originSolarSystem.id) ||
      !Array.isArray(insurgencies)
    )
      return [];
    return [
      {
        pirateFactionId,
        baseSystemId: originSolarSystem.id,
        corruptionNeeded: corruptionThresHold,
        suppressionNeeded: suppressionThresHold,
        systems: insurgencies.flatMap((row): InsurgencySystemSnapshot[] => {
          if (!isRecord(row) || !isRecord(row.solarSystem) || !isId(row.solarSystem.id)) return [];
          const { corruptionState, corruptionPercentage, suppressionState, suppressionPercentage } =
            row;
          if (
            !isFiniteNumber(corruptionState) ||
            !isFiniteNumber(corruptionPercentage) ||
            !isFiniteNumber(suppressionState) ||
            !isFiniteNumber(suppressionPercentage)
          )
            return [];
          return [
            {
              id: row.solarSystem.id,
              corruption: corruptionState,
              corruptionPercent: tenth(corruptionPercentage),
              suppression: suppressionState,
              suppressionPercent: tenth(suppressionPercentage),
            },
          ];
        }),
      },
    ];
  });
}

export function parseFactionWarfareState(body: unknown): FactionWarfareState {
  const stored = isRecord(body) ? body : {};
  return {
    hours: Array.isArray(stored.hours) ? stored.hours : [],
    days: Array.isArray(stored.days) ? stored.days : [],
    insurgencies: isRecord(stored.insurgencies)
      ? (stored.insurgencies as unknown as FactionWarfareState['insurgencies'])
      : null,
  };
}

function heldBy(systems: WarSystems): Record<string, number> {
  const held: Record<string, number> = {};
  for (const [occupier] of Object.values(systems)) held[occupier] = (held[occupier] ?? 0) + 1;
  return held;
}

export function foldFactionWarfare(
  state: FactionWarfareState,
  now: number,
  war: WarSystems | null,
  insurgencies: InsurgencySnapshot[] | null
): FactionWarfareState {
  const next: FactionWarfareState = {
    ...state,
    insurgencies:
      insurgencies === null ? state.insurgencies : { updatedAt: now, active: insurgencies },
  };
  if (war === null) return next;
  const hour = Math.floor(now / HOUR_MS);
  const last = state.hours.at(-1);
  const sameHour = last !== undefined && Math.floor(last.at / HOUR_MS) === hour;
  next.hours = [...state.hours, ...(sameHour ? [] : [{ at: now, systems: war }])].filter(
    (h) => now - h.at <= KEEP_HOURS_MS
  );
  const date = new Date(now).toISOString().slice(0, 10);
  next.days = [...state.days.filter((d) => d.date !== date), { date, held: heldBy(war) }].slice(
    -FW_HISTORY_DAYS
  );
  return next;
}

export function changesSince(
  hours: FactionWarfareState['hours'],
  now: number,
  war: WarSystems
): FactionWarfareDoc['changes'] {
  const old = hours.filter((h) => now - h.at >= CHANGE_MIN_AGE_MS);
  if (old.length === 0) return null;
  const distance = (at: number) => Math.abs(now - at - CHANGE_WINDOW_MS);
  const base = old.reduce((a, b) => (distance(b.at) < distance(a.at) ? b : a)).systems;
  const changes: Record<string, number | 'captured'> = {};
  for (const [id, [occupier, contested]] of Object.entries(war)) {
    const before = base[id];
    if (!before) continue;
    changes[id] = before[0] === occupier ? tenth(contested - before[1]) : 'captured';
  }
  return changes;
}
