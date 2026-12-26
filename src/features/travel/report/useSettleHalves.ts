import { useEffect, useRef } from 'react';
import { storedScanOf } from '@/engine/pilotList/scanCompare';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { swapLastLocal, swapLastScan } from '../scanHistory';
import { useScanReport } from './reportStore';
import { systemFromLocation, systemFromScan } from './resolveSystem';

export function useSettleHalves(): void {
  const local = useScanReport((state) => state.local);
  const scan = useScanReport((state) => state.scan);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const started = useRef(new Set<number>());

  useEffect(() => {
    if (scan === null || scan.previous !== undefined || started.current.has(scan.id)) return;
    started.current.add(scan.id);
    const { id, at, paste } = scan;
    void (async () => {
      const system =
        scan.system === undefined
          ? ((await systemFromScan(paste.rows).catch(() => null)) ??
            (await systemFromLocation(characterId)))
          : scan.system;
      useScanReport.getState().settle('dscan', id, system);
      const previous = await swapLastScan(
        storedScanOf(paste.rows, at, system?.systemId ?? null)
      ).catch(() => null);
      useScanReport.getState().setPrevious('dscan', id, previous as never);
    })();
  }, [scan, characterId]);

  useEffect(() => {
    if (local === null || local.previous !== undefined || started.current.has(local.id)) return;
    started.current.add(local.id);
    const { id, paste } = local;
    void (async () => {
      const system =
        local.system === undefined ? await systemFromLocation(characterId) : local.system;
      useScanReport.getState().settle('local', id, system);
      const previous = await swapLastLocal(paste.names).catch(() => null);
      useScanReport.getState().setPrevious('local', id, previous as never);
    })();
  }, [local, characterId]);
}
