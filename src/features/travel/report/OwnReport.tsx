import { useActiveCharacter } from '@/stores/activeCharacter';
import { DscanShareControl } from '../DscanShareControl';
import { useHiddenFleet, useScanReport } from './reportStore';
import { ScanReport } from './ScanReport';
import { useEsiFleet } from './useEsiFleet';
import { useSettleHalves } from './useSettleHalves';

export function OwnReport() {
  useSettleHalves();
  useEsiFleet();
  const local = useScanReport((state) => state.local);
  const scan = useScanReport((state) => state.scan);
  const latest = useScanReport((state) => state.latest);
  const fleet = useHiddenFleet();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  return (
    <ScanReport
      report={{ local, scan, latest }}
      audience="own"
      fleet={fleet}
      share={(source) =>
        (local !== null || scan !== null) && (
          <DscanShareControl source={source} characterId={characterId} />
        )
      }
    />
  );
}
