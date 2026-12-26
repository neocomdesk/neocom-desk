import type { SnapshotSource } from '@/engine/pilotList/dscanSnapshot';
import {
  withoutFleetNames,
  withoutFleetShips,
  type FleetMember,
} from '@/engine/pilotList/fleetPaste';
import type { ReportHalves } from './reportStore';

export function shareSource(
  { local, scan }: ReportHalves,
  fleet: readonly FleetMember[]
): SnapshotSource {
  let scanText: string | null = null;
  if (scan !== null) {
    const lines = scan.paste.text.split('\n');
    scanText = withoutFleetShips(scan.paste.rows, fleet)
      .map((index) => lines[index])
      .join('\n');
  }
  const location = [scan, local].find((half) => half?.system?.from === 'location');
  return {
    scanText,
    names: local === null ? null : withoutFleetNames(local.paste.names, fleet),
    overflow: local?.paste.overflow,
    scanAt: scan?.at,
    localAt: local?.at,
    systemId: scan?.system?.from === 'scan' ? scan.system.systemId : location?.system?.systemId,
  };
}
