import { useCallback, useMemo } from 'react';
import type { PilotPaste } from '@/engine/pilotList/parsePilotPaste';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { systemFromScan } from './resolveSystem';
import type { ShownReport } from './ScanReport';

export function useStaticReport(paste: PilotPaste, at: number): ShownReport {
  const rows = paste.kind === 'dscan' ? paste.rows : null;
  const system = useKeyedLoad(
    rows === null ? null : rows.map((row) => `${row.typeId}|${row.name}`).join(','),
    useCallback(async () => (rows === null ? null : systemFromScan(rows)), [rows])
  );
  const found = system.status === 'ready' ? system.data : null;
  return useMemo(() => {
    const half = { id: 0, at, system: found, previous: null };
    return paste.kind === 'local'
      ? { local: { ...half, paste }, scan: null, latest: 'local' }
      : { local: null, scan: { ...half, paste }, latest: 'dscan' };
  }, [paste, at, found]);
}
