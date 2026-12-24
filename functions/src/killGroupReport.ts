import type {
  KillGroupReport,
  KillIndexEntry,
  KillReportShip,
  KillRow,
  LossRow,
} from './killIndexKeys.js';
import { isNpcCorporation } from './npcCorporation.js';
import { commonFit, type TypeTest } from './lossFits.js';
import { isPodTypeId } from './podTypes.js';
import { DAY_MS, HOUR_MS, MINUTE_MS } from './timeConstants.js';

export const REPORT_SHIPS = 8;
export const REPORT_SYSTEMS = 5;
export const MIN_FITS_ALIKE = 3;
export const MIN_FIT_PILOTS = 2;
export const MIN_FIT_SHARE = 0.2;
const MINUTES_PER_DAY = DAY_MS / MINUTE_MS;
const HOURS_PER_WEEK = 7 * 24;
const MONTH_MINUTES = (30 * DAY_MS) / MINUTE_MS;

export interface ShipFacts {
  isShip: TypeTest;
  isModule: TypeTest;
}

const byCount = (a: readonly [number, number], b: readonly [number, number]): number =>
  b[1] - a[1] || a[0] - b[0];

function add<Key>(counts: Map<Key, number>, key: Key): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

function victimsOf(kills: readonly KillRow[]): number[] {
  const victims = new Map<number, [kills: number, lastDay: number]>();
  for (const [, minute, , , corporationId, allianceId] of kills) {
    const day = Math.floor(minute / MINUTES_PER_DAY);
    for (const id of [corporationId, allianceId]) {
      if (id === 0 || isNpcCorporation(id)) continue;
      const [count, last] = victims.get(id) ?? [0, 0];
      victims.set(id, [count + 1, Math.max(last, day)]);
    }
  }
  return [...victims].flatMap(([id, [count, lastDay]]) => [id, count, lastDay]);
}

export function groupReport(
  entry: KillIndexEntry,
  through: string,
  { isShip, isModule }: ShipFacts
): KillGroupReport {
  const endMinute = (Date.parse(`${through}T00:00:00Z`) + DAY_MS) / MINUTE_MS;
  const kills = entry.kills.filter((row) => !isPodTypeId(row[3]));
  const losses = entry.losses.filter((row) => !isPodTypeId(row[3]));
  const monthsOf = (rows: readonly { 1: number }[]): [recent: number, before: number] => {
    const within = (from: number, to: number) =>
      rows.filter((row) => row[1] >= endMinute - from && row[1] < endMinute - to).length;
    return [within(MONTH_MINUTES, 0), within(2 * MONTH_MINUTES, MONTH_MINUTES)];
  };

  const systems = new Map<number, number>();
  const hours = new Array<number>(HOURS_PER_WEEK).fill(0);
  for (const [, minute, systemId] of [...kills, ...losses]) {
    add(systems, systemId);
    const at = new Date(minute * MINUTE_MS);
    hours[at.getUTCDay() * (DAY_MS / HOUR_MS) + at.getUTCHours()] += 1;
  }

  const flown = new Map<number, number>();
  for (const row of kills) {
    row[7].forEach((shipTypeId, i) => {
      if (i % 2 === 0 && isShip(shipTypeId)) add(flown, shipTypeId);
    });
  }
  const lost = new Map<number, LossRow[]>();
  for (const row of losses) {
    if (!isShip(row[3])) continue;
    const held = lost.get(row[3]);
    if (held) held.push(row);
    else lost.set(row[3], [row]);
  }
  const ships = [...new Set([...flown.keys(), ...lost.keys()])]
    .map((id): [number, number] => [id, (flown.get(id) ?? 0) + (lost.get(id)?.length ?? 0)])
    .sort(byCount)
    .slice(0, REPORT_SHIPS)
    .map(([id]): KillReportShip => {
      const rows = lost.get(id) ?? [];
      const fit = commonFit(rows, isModule);
      const shared =
        fit !== null &&
        fit.alike >= MIN_FITS_ALIKE &&
        fit.alike / fit.of >= MIN_FIT_SHARE &&
        fit.pilots >= MIN_FIT_PILOTS;
      return [
        id,
        flown.get(id) ?? 0,
        rows.length,
        shared ? [fit.killmailId, fit.alike, fit.of] : null,
      ];
    });

  return {
    kills: monthsOf(kills),
    losses: monthsOf(losses),
    ships,
    systems: [...systems].sort(byCount).slice(0, REPORT_SYSTEMS),
    hours,
    victims: victimsOf(kills),
  };
}
