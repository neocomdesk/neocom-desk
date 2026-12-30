import { assetStackValue, type EngineAsset } from '@/engine/assetTree';

export type SelectionState = 'checked' | 'unchecked' | 'indeterminate';

export function selectionStateForIds(
  ids: readonly number[],
  selected: ReadonlySet<number>
): SelectionState {
  if (ids.length === 0) return 'unchecked';
  const selectedCount = ids.filter((id) => selected.has(id)).length;
  if (selectedCount === 0) return 'unchecked';
  return selectedCount === ids.length ? 'checked' : 'indeterminate';
}

export function toggleSelection(
  selected: ReadonlySet<number>,
  ids: readonly number[]
): Set<number> {
  const next = new Set(selected);
  const allSelected = ids.length > 0 && ids.every((id) => next.has(id));
  for (const id of ids) {
    if (allSelected) next.delete(id);
    else next.add(id);
  }
  return next;
}

export function selectAll(selected: ReadonlySet<number>, ids: readonly number[]): Set<number> {
  const next = new Set(selected);
  for (const id of ids) next.add(id);
  return next;
}

export function quantityLinesForSelection(
  itemIds: readonly number[],
  assetsByItemId: ReadonlyMap<number, { type_id: number; quantity: number }>,
  typeNames: ReadonlyMap<number, string>
): string[] {
  const totals = new Map<number, number>();
  for (const id of itemIds) {
    const asset = assetsByItemId.get(id);
    if (!asset) continue;
    totals.set(asset.type_id, (totals.get(asset.type_id) ?? 0) + asset.quantity);
  }
  return [...totals].map(
    ([typeId, quantity]) => `${typeNames.get(typeId) ?? `Type #${typeId}`} x${quantity}`
  );
}

export function namesForSelection(
  itemIds: readonly number[],
  assetsByItemId: ReadonlyMap<number, { type_id: number }>,
  typeNames: ReadonlyMap<number, string>
): string[] {
  return itemIds
    .map((id) => assetsByItemId.get(id))
    .filter((a): a is { type_id: number } => a !== undefined)
    .map((a) => typeNames.get(a.type_id) ?? `Type #${a.type_id}`);
}

type TotalsAsset = Pick<
  EngineAsset,
  'item_id' | 'type_id' | 'quantity' | 'is_blueprint_copy' | 'is_singleton'
>;

export type UnitVolumeOf = (
  asset: Pick<EngineAsset, 'type_id' | 'is_singleton'>
) => number | undefined;

export function isPackagedStack(asset: Pick<EngineAsset, 'is_singleton'>): boolean {
  return asset.is_singleton === false;
}

export function unitVolumeLookup(
  volumeByTypeId: ReadonlyMap<number, number>,
  packagedVolumeByTypeId: ReadonlyMap<number, number>
): UnitVolumeOf {
  return (asset) => {
    const full = volumeByTypeId.get(asset.type_id);
    return isPackagedStack(asset) ? (packagedVolumeByTypeId.get(asset.type_id) ?? full) : full;
  };
}

export interface SelectionTotals {
  isk: number;
  volume: number;
  unpriced: number;
}

export function selectionTotals(
  itemIds: Iterable<number>,
  assetsByItemId: ReadonlyMap<number, TotalsAsset>,
  priceByTypeId: ReadonlyMap<number, number>,
  itemValueByItemId: ReadonlyMap<number, number>,
  unitVolumeOf: UnitVolumeOf
): SelectionTotals {
  const totals: SelectionTotals = { isk: 0, volume: 0, unpriced: 0 };
  for (const id of itemIds) {
    const asset = assetsByItemId.get(id);
    if (!asset) continue;
    const value = assetStackValue(asset, priceByTypeId, itemValueByItemId);
    if (value > 0) totals.isk += value;
    else if (!asset.is_blueprint_copy) totals.unpriced += 1;
    totals.volume += asset.quantity * (unitVolumeOf(asset) ?? 0);
  }
  return totals;
}

export interface MatchTotals extends SelectionTotals {
  units: number | null;
}

function oneTypeUnits(assets: readonly TotalsAsset[]): number | null {
  const oneType = assets.length > 0 && assets.every((a) => a.type_id === assets[0].type_id);
  return oneType ? assets.reduce((sum, asset) => sum + asset.quantity, 0) : null;
}

export function matchTotals(
  assets: readonly TotalsAsset[],
  priceByTypeId: ReadonlyMap<number, number>,
  itemValueByItemId: ReadonlyMap<number, number>,
  unitVolumeOf: UnitVolumeOf
): MatchTotals {
  const totals = selectionTotals(
    assets.map((asset) => asset.item_id),
    new Map(assets.map((asset) => [asset.item_id, asset])),
    priceByTypeId,
    itemValueByItemId,
    unitVolumeOf
  );
  return { ...totals, units: oneTypeUnits(assets) };
}

export function searchTotals<A extends TotalsAsset>(
  matches: readonly A[],
  contentIdsOf: (match: A) => readonly number[],
  assetsByItemId: ReadonlyMap<number, A>,
  priceByTypeId: ReadonlyMap<number, number>,
  itemValueByItemId: ReadonlyMap<number, number>,
  unitVolumeOf: UnitVolumeOf
): { totals: MatchTotals; scope: A[] } {
  const held = new Set(matches.flatMap(contentIdsOf));
  const scopeIds = new Set([...matches.map((match) => match.item_id), ...held]);
  const totalsOf = (ids: Iterable<number>) =>
    selectionTotals(ids, assetsByItemId, priceByTypeId, itemValueByItemId, unitVolumeOf);
  const outermost = matches.map((match) => match.item_id).filter((id) => !held.has(id));
  return {
    totals: {
      ...totalsOf(scopeIds),
      volume: totalsOf(outermost).volume,
      units: oneTypeUnits(matches),
    },
    scope: [...scopeIds].flatMap((id) => assetsByItemId.get(id) ?? []),
  };
}
