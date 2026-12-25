import { isFiniteNumber, isId, isRecord } from './guards.js';
import { DAY_MS, HOUR_MS, utcDay } from './timeConstants.js';

export const FW_HISTORY_DAYS = 90;
const CHANGE_WINDOW_MS = DAY_MS;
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

export type WarChanges = Record<string, number | 'captured'> | null;

export interface FactionWarfareState {
  hours: { at: number; systems: WarSystems }[];
  war: { updatedAt: number; changes: WarChanges } | null;
  days: HeldDay[];
  insurgencies: { updatedAt: number; active: InsurgencySnapshot[] } | null;
}

export interface FactionWarfareDoc {
  updatedAt: number;
  changes: WarChanges;
  days: HeldDay[];
  insurgencies: FactionWarfareState['insurgencies'];
}

const tenth = (value: number) => Math.round(value * 10) / 10;
const flooredTenth = (value: number) => Math.floor(value * 10) / 10;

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

function parseInsurgencySystem(row: unknown): InsurgencySystemSnapshot | null {
  if (!isRecord(row) || !isRecord(row.solarSystem) || !isId(row.solarSystem.id)) return null;
  const { corruptionState, corruptionPercentage, suppressionState, suppressionPercentage } = row;
  if (
    !isFiniteNumber(corruptionState) ||
    !isFiniteNumber(corruptionPercentage) ||
    !isFiniteNumber(suppressionState) ||
    !isFiniteNumber(suppressionPercentage)
  )
    return null;
  return {
    id: row.solarSystem.id,
    corruption: corruptionState,
    corruptionPercent: flooredTenth(corruptionPercentage),
    suppression: suppressionState,
    suppressionPercent: flooredTenth(suppressionPercentage),
  };
}

function allOrNull<T, R>(rows: readonly T[], parse: (row: T) => R | null): R[] | null {
  const parsed = rows.map(parse);
  return parsed.some((row) => row === null) ? null : (parsed as R[]);
}

function parseCampaign(campaign: Record<string, unknown>): InsurgencySnapshot | null {
  const {
    pirateFactionId,
    corruptionThresHold,
    suppressionThresHold,
    originSolarSystem,
    insurgencies,
  } = campaign;
  const systems = Array.isArray(insurgencies)
    ? allOrNull(insurgencies, parseInsurgencySystem)
    : null;
  if (
    systems === null ||
    !isId(pirateFactionId) ||
    !isFiniteNumber(corruptionThresHold) ||
    !isFiniteNumber(suppressionThresHold) ||
    !isRecord(originSolarSystem) ||
    !isId(originSolarSystem.id)
  )
    return null;
  return {
    pirateFactionId,
    baseSystemId: originSolarSystem.id,
    corruptionNeeded: corruptionThresHold,
    suppressionNeeded: suppressionThresHold,
    systems,
  };
}

export function parseInsurgencies(body: unknown): InsurgencySnapshot[] | null {
  if (!Array.isArray(body)) return null;
  const campaigns = body.filter(isRecord).filter((c) => typeof c.state === 'string');
  if (campaigns.length < body.length) return null;
  return allOrNull(
    campaigns.filter((c) => c.state === 'ACTIVE'),
    parseCampaign
  );
}

const isHour = (hour: unknown): hour is FactionWarfareState['hours'][number] =>
  isRecord(hour) && isFiniteNumber(hour.at) && isRecord(hour.systems);
const isDay = (day: unknown): day is HeldDay =>
  isRecord(day) && typeof day.date === 'string' && isRecord(day.held);

export function parseFactionWarfareState(stored: unknown): FactionWarfareState {
  if (stored === null) return { hours: [], days: [], war: null, insurgencies: null };
  if (!isRecord(stored) || !Array.isArray(stored.hours) || !Array.isArray(stored.days))
    throw new Error('Faction warfare: the saved history is unreadable; nothing overwritten');
  const { war, insurgencies } = stored as unknown as FactionWarfareState;
  return {
    hours: stored.hours.filter(isHour),
    days: stored.days.filter(isDay),
    war: isRecord(war) ? war : null,
    insurgencies: isRecord(insurgencies) ? insurgencies : null,
  };
}

export function heldBy(systems: WarSystems): Record<string, number> {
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
  next.war = { updatedAt: now, changes: changesSince(next.hours, now, war) };
  const date = utcDay(now);
  next.days = [...state.days.filter((d) => d.date !== date), { date, held: heldBy(war) }].slice(
    -FW_HISTORY_DAYS
  );
  return next;
}

export function withPastDays(
  state: FactionWarfareState,
  past: readonly HeldDay[]
): FactionWarfareState {
  const saved = new Set(state.days.map((d) => d.date));
  const days = [...state.days, ...past.filter((d) => !saved.has(d.date))];
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { ...state, days: days.slice(-FW_HISTORY_DAYS) };
}

export function changesSince(
  hours: FactionWarfareState['hours'],
  now: number,
  war: WarSystems
): WarChanges {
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
