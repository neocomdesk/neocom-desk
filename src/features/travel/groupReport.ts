import { DAY_HOURS } from '@/engine/activityHours';
import { isFiniteNumber, isPlainRecord } from '@/engine/guards';
import { MINUTE_MS } from '@/lib/age';
import { createTtlCache } from '@/lib/ttlCache';
import {
  killReportKey,
  type KillGroupReport,
  type KillIndexCoverage,
  type KillReportKind,
} from '../../../functions/src/killIndexKeys';
import { fetchKillFile } from './killIndex';

export interface KillReportRead extends KillIndexCoverage {
  report: KillGroupReport;
}

const reportCache = createTtlCache<KillReportRead>({ ttlMs: 10 * MINUTE_MS, max: 20 });

const HOURS_PER_WEEK = 7 * DAY_HOURS;

const areNumbers = (value: unknown, length: number): boolean =>
  Array.isArray(value) && value.length === length && value.every(isFiniteNumber);

const isShip = (value: unknown): boolean =>
  Array.isArray(value) &&
  areNumbers(value.slice(0, 3), 3) &&
  (value[3] === null || areNumbers(value[3], 3));

function isReport(value: unknown): value is KillGroupReport {
  return (
    isPlainRecord(value) &&
    areNumbers(value.kills, 2) &&
    areNumbers(value.losses, 2) &&
    areNumbers(value.hours, HOURS_PER_WEEK) &&
    Array.isArray(value.ships) &&
    value.ships.every(isShip) &&
    Array.isArray(value.systems) &&
    value.systems.every((system) => areNumbers(system, 2))
  );
}

export function readGroupReport(kind: KillReportKind, id: number): Promise<KillReportRead | null> {
  return reportCache.get(`${kind}:${id}`, async () => {
    const file = await fetchKillFile(killReportKey(kind, id));
    const report = file?.entries[id];
    if (!file || !isReport(report)) return null;
    const { from, through, missing } = file;
    return { from, through, missing, report };
  });
}

export function resetKillReportCache(): void {
  reportCache.clear();
}
