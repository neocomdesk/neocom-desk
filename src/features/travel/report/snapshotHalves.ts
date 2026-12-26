import type { ReadSnapshot } from '@/engine/pilotList/dscanSnapshot';
import type { DscanPaste, LocalPaste } from '@/engine/pilotList/parsePilotPaste';

export function snapshotPastes(snapshot: ReadSnapshot): {
  scan: DscanPaste | null;
  local: LocalPaste | null;
} {
  const { text, typeIds, rows, names, overflow } = snapshot;
  return {
    scan: rows.length === 0 ? null : { kind: 'dscan', text, typeIds, rows },
    local: names.length === 0 ? null : { kind: 'local', names, overflow },
  };
}
