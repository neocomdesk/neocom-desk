import type { AssetTreeStation } from '@/engine/assetTree';
import type { CharacterAsset } from '@/esi/endpoints';

export interface MergedCharacterAssets {
  assets: readonly CharacterAsset[];
  ownerByItemId: ReadonlyMap<number, number>;
}

const NO_OWNERS: ReadonlyMap<number, number> = new Map();

export function mergeCharacterAssets(
  own: readonly CharacterAsset[],
  others: readonly { characterId: number; assets: readonly CharacterAsset[] }[]
): MergedCharacterAssets {
  if (others.length === 0) return { assets: own, ownerByItemId: NO_OWNERS };
  const seen = new Set(own.map((asset) => asset.item_id));
  const assets = [...own];
  const ownerByItemId = new Map<number, number>();
  for (const { characterId, assets: held } of others) {
    for (const asset of held) {
      if (seen.has(asset.item_id)) continue;
      seen.add(asset.item_id);
      assets.push(asset);
      ownerByItemId.set(asset.item_id, characterId);
    }
  }
  return { assets, ownerByItemId };
}

const NO_OWNER_NAMES: ReadonlyMap<number, readonly string[]> = new Map();

export function ownerNamesByStation(
  stations: readonly AssetTreeStation[],
  ownerByItemId: ReadonlyMap<number, number>,
  activeCharacterId: number | null,
  nameById: ReadonlyMap<number, string>
): ReadonlyMap<number, readonly string[]> {
  if (ownerByItemId.size === 0) return NO_OWNER_NAMES;
  const out = new Map<number, readonly string[]>();
  for (const station of stations) {
    const owners = new Set<number>();
    for (const node of station.children) {
      if (node.kind === 'bay') continue;
      const owner = ownerByItemId.get(node.asset.item_id) ?? activeCharacterId;
      if (owner !== null) owners.add(owner);
    }
    if (owners.size === 1 && activeCharacterId !== null && owners.has(activeCharacterId)) continue;
    out.set(
      station.locationId,
      [...owners].flatMap((id) => nameById.get(id) ?? [])
    );
  }
  return out;
}
