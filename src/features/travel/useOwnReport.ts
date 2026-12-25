import { useCallback } from 'react';
import { useActiveCorporationId } from '@/features/corp/owner';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { readGroupReport } from './groupReport';

export interface OwnReport {
  ownId: number;
  report: KillGroupReport;
}

export function useOwnReport(
  groupId: number,
  memberIds: readonly number[] | null
): OwnReport | null {
  const ownId = useActiveCorporationId();
  const compared =
    ownId !== null && ownId !== groupId && memberIds !== null && !memberIds.includes(ownId);
  const loadOwn = useCallback(
    () => (ownId === null ? Promise.resolve(null) : readGroupReport('corporations', ownId)),
    [ownId]
  );
  const report = useKeyedLoad(compared ? String(ownId) : null, loadOwn).data?.report;
  return compared && report ? { ownId, report } : null;
}
