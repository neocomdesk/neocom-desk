import { useCallback, useMemo } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import type { DscanPaste, LocalPaste } from '@/engine/pilotList/parsePilotPaste';
import type { SystemFix } from './reportStore';
import { systemFromScan } from './resolveSystem';
import type { ShownReport } from './useReportModel';

export interface StaticPastes {
  scan: DscanPaste | null;
  local: LocalPaste | null;
  scanAt: number;
  localAt: number;
  systemId: number | null;
}

export function useStaticReport({
  scan,
  local,
  scanAt,
  localAt,
  systemId,
}: StaticPastes): ShownReport {
  const rows = scan?.rows ?? null;
  const loaded = useKeyedLoad(
    rows === null ? null : rows.map((row) => `${row.typeId}|${row.name}`).join(','),
    useCallback(async () => (rows === null ? null : systemFromScan(rows)), [rows])
  );
  const fromScan = loaded.status === 'ready' ? loaded.data : null;
  return useMemo(() => {
    const system: SystemFix | null =
      fromScan ?? (systemId === null ? null : { systemId, from: 'sender', near: null });
    const half = { id: 0, system, previous: null };
    return {
      local: local === null ? null : { ...half, at: localAt, paste: local },
      scan: scan === null ? null : { ...half, at: scanAt, paste: scan },
      latest: scan === null || localAt > scanAt ? 'local' : 'dscan',
    };
  }, [scan, local, scanAt, localAt, systemId, fromScan]);
}
