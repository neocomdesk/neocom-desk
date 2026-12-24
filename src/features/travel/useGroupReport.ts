import { useCallback } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillReportKind } from '../../../functions/src/killIndexKeys';
import { readGroupReport, type KillReportRead } from './groupReport';

export function useGroupReport(
  kind: KillReportKind,
  id: number
): { combat: KillReportRead | null; loading: boolean } {
  const loadReport = useCallback(() => readGroupReport(kind, id), [kind, id]);
  const load = useKeyedLoad(`${kind}:${id}`, loadReport);
  return { combat: load.data ?? null, loading: load.status === 'loading' };
}
