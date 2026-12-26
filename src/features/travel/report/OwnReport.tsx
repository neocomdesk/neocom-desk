import { useActiveCharacter } from '@/stores/activeCharacter';
import { DscanShareControl } from '../DscanShareControl';
import { useScanReport } from './reportStore';
import { ScanReport } from './ScanReport';
import { shareSource } from './shareSource';
import { useSettleHalves } from './useSettleHalves';

export function OwnReport() {
  useSettleHalves();
  const local = useScanReport((state) => state.local);
  const scan = useScanReport((state) => state.scan);
  const latest = useScanReport((state) => state.latest);
  const fleet = useScanReport((state) => state.fleet);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  return (
    <ScanReport
      report={{ local, scan, latest }}
      audience="own"
      fleet={fleet}
      share={
        (local !== null || scan !== null) && (
          <DscanShareControl
            source={shareSource({ local, scan }, fleet)}
            characterId={characterId}
          />
        )
      }
    />
  );
}
