import { useCallback, useMemo } from 'react';
import type { CharacterAsset } from '@/esi/endpoints';
import { loadTypePackagedVolumes } from '@/features/character/typeNames';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { isPackagedStack, unitVolumeLookup } from './assetSelection';

const NONE: ReadonlyMap<number, number> = new Map();

export function usePackagedVolumes(
  assets: readonly CharacterAsset[],
  volumeByTypeId: ReadonlyMap<number, number>
) {
  const typeIds = useMemo(
    () => idSetKey(assets.filter(isPackagedStack).map((asset) => asset.type_id)),
    [assets]
  );
  const load = useCallback(
    () => loadTypePackagedVolumes(typeIds.split(',').map(Number)),
    [typeIds]
  );
  const packagedByTypeId = useKeyedLoad(typeIds === '' ? null : typeIds, load).data ?? NONE;
  return useMemo(
    () => ({
      unitVolumeOf: unitVolumeLookup(volumeByTypeId, packagedByTypeId),
      isPackaged: (asset: CharacterAsset) => {
        const packaged = packagedByTypeId.get(asset.type_id);
        return (
          isPackagedStack(asset) &&
          packaged !== undefined &&
          packaged !== volumeByTypeId.get(asset.type_id)
        );
      },
    }),
    [volumeByTypeId, packagedByTypeId]
  );
}
