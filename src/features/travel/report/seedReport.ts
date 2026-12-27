import type { ReadSnapshot } from '@/engine/pilotList/dscanSnapshot';
import { useScanReport, type SystemFix } from './reportStore';
import { systemFromScan } from './resolveSystem';
import { snapshotPastes } from './snapshotHalves';

export async function seedReport(snapshot: ReadSnapshot): Promise<void> {
  const { scan, local } = snapshotPastes(snapshot);
  const fromScan = scan === null ? null : await systemFromScan(scan.rows).catch(() => null);
  const system: SystemFix | null =
    fromScan ??
    (snapshot.systemId === null
      ? null
      : { systemId: snapshot.systemId, from: 'sender', near: null });
  const { clear, add } = useScanReport.getState();
  clear();
  if (scan !== null) add(scan, { at: snapshot.scanAt ?? 0, system, previous: null });
  if (local !== null) add(local, { at: snapshot.localAt ?? 0, system, previous: null });
}
