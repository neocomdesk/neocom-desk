import { corpCacheKey, readCachedRows } from '@/esi/cache';
import type { CorporationAsset } from '@/esi/endpoints';
import { readCachedTypeNames } from '@/features/character/typeNames';
import { CORP_ASSETS_KEY } from '@/features/corp/assets';
import type { NamedStock } from './itemsProvider';

export async function loadCorpStock(
  characterId: number,
  corporationId: number
): Promise<NamedStock[]> {
  const rows = await readCachedRows<CorporationAsset[]>(
    [characterId],
    corpCacheKey(corporationId, CORP_ASSETS_KEY)
  );
  const totals = new Map<number, number>();
  for (const { type_id, quantity } of rows.get(characterId)?.data ?? []) {
    totals.set(type_id, (totals.get(type_id) ?? 0) + quantity);
  }
  const names = await readCachedTypeNames([...totals.keys()]);
  return [...totals].map(([typeId, quantity]) => ({
    typeId,
    name: names.get(typeId) ?? '',
    quantity,
  }));
}
