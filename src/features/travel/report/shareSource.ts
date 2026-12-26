import type { SnapshotSource } from '@/engine/pilotList/dscanSnapshot';
import { withoutFleetNames, type FleetMember } from '@/engine/pilotList/fleetPaste';
import type { ReportHalves } from './reportStore';

export function shareSource(
  { local, scan }: ReportHalves,
  fleet: readonly FleetMember[],
  { keptRows, systemId }: { keptRows: readonly number[] | null; systemId: number | null }
): SnapshotSource {
  let scanText: string | null = null;
  if (scan !== null && keptRows !== null) {
    const lines = scan.paste.text.split('\n');
    scanText = keptRows.map((index) => lines[index]).join('\n');
  }
  return {
    scanText,
    names: local === null ? null : withoutFleetNames(local.paste.names, fleet),
    overflow: local?.paste.overflow,
    scanAt: scan?.at,
    localAt: local?.at,
    systemId,
  };
}
