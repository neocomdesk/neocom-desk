import { useCallback } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillReportKind } from '../../../functions/src/killIndexKeys';
import { readGroupReport, type KillReportRead } from './groupReport';

export interface GroupReportState {
  combat: KillReportRead | null;
  hidesAllTimeShips: boolean;
}

export function useGroupReport(kind: KillReportKind, id: number): GroupReportState {
  const loadReport = useCallback(() => readGroupReport(kind, id), [kind, id]);
  const load = useKeyedLoad(`${kind}:${id}`, loadReport);
  const combat = load.data ?? null;
  return {
    combat,
    hidesAllTimeShips:
      load.status === 'loading' || (combat !== null && combat.report.ships.length > 0),
  };
}
