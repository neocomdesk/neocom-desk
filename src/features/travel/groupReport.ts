import { isPlainRecord } from '@/engine/guards';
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

const LISTS = ['kills', 'losses', 'ships', 'systems', 'hours'] as const;

function isReport(value: unknown): value is KillGroupReport {
  return isPlainRecord(value) && LISTS.every((list) => Array.isArray(value[list]));
}

export function readKillReport(kind: KillReportKind, id: number): Promise<KillReportRead | null> {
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
