import { useCallback, useMemo } from 'react';
import type { CharacterAsset } from '@/esi/endpoints';
import { loadTypePackagedVolumes } from '@/features/character/typeNames';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const NONE: ReadonlyMap<number, number> = new Map();

export function usePackagedVolumes(assets: readonly CharacterAsset[]): ReadonlyMap<number, number> {
  const typeIds = useMemo(
    () => idSetKey(assets.filter((asset) => !asset.is_singleton).map((asset) => asset.type_id)),
    [assets]
  );
  const load = useCallback(
    () => loadTypePackagedVolumes(typeIds.split(',').map(Number)),
    [typeIds]
  );
  const { data } = useKeyedLoad(typeIds === '' ? null : typeIds, load);
  return data ?? NONE;
}
