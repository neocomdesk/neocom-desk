import { db } from '@/db';
import { characterIdsWithScopes } from '@/app/characterIdsWithScopes';
import { readCachedRows } from '@/esi/cache';
import type { CharacterAsset } from '@/esi/endpoints';
import { requiredScopesForEndpoints } from '@/esi/registry';
import { KEY as ASSETS_KEY } from '@/features/assets/assets';
import { readCachedTypeNames } from '@/features/character/typeNames';

export interface PaletteAssetHolder {
  readonly characterId: number;
  readonly characterName: string;
  readonly quantity: number;
}

export interface PaletteAsset {
  readonly typeId: number;
  readonly name: string;
  readonly quantity: number;
  readonly holders: readonly PaletteAssetHolder[];
}

export interface CharacterAssetList {
  readonly characterId: number;
  readonly name: string;
  readonly assets: readonly CharacterAsset[];
}

export function buildPaletteAssets(
  lists: readonly CharacterAssetList[],
  names: ReadonlyMap<number, string>
): PaletteAsset[] {
  const byType = new Map<number, Map<number, PaletteAssetHolder>>();
  for (const list of lists) {
    for (const { type_id, quantity } of list.assets) {
      let holders = byType.get(type_id);
      if (!holders) byType.set(type_id, (holders = new Map()));
      const held = holders.get(list.characterId)?.quantity ?? 0;
      holders.set(list.characterId, {
        characterId: list.characterId,
        characterName: list.name,
        quantity: held + quantity,
      });
    }
  }
  return [...byType].map(([typeId, holders]) => {
    const all = [...holders.values()];
    return {
      typeId,
      name: names.get(typeId) ?? '',
      quantity: all.reduce((sum, holder) => sum + holder.quantity, 0),
      holders: all,
    };
  });
}

const ASSETS_SCOPES = requiredScopesForEndpoints(['getCharacterAssets']);

export interface PaletteAssetsScope {
  readonly total: number;
  readonly missing: readonly string[];
}

export interface PaletteAssetData {
  readonly assets: readonly PaletteAsset[];
  readonly scope: PaletteAssetsScope;
}

export async function loadPaletteAssets(): Promise<PaletteAssetData> {
  const [characters, grantedIds] = await Promise.all([
    db.characters.toArray(),
    characterIdsWithScopes(ASSETS_SCOPES),
  ]);
  const granted = new Set(grantedIds);
  const holders = characters.filter((character) => granted.has(character.characterId));
  const rows = await readCachedRows<CharacterAsset[]>(
    holders.map((character) => character.characterId),
    ASSETS_KEY
  );
  const lists = holders.flatMap(({ characterId, name }) => {
    const row = rows.get(characterId);
    return row ? [{ characterId, name, assets: row.data }] : [];
  });
  const names = await readCachedTypeNames(
    lists.flatMap((list) => list.assets.map((a) => a.type_id))
  );
  return {
    assets: buildPaletteAssets(lists, names),
    scope: {
      total: characters.length,
      missing: characters
        .filter((character) => !rows.has(character.characterId))
        .map((character) => character.name),
    },
  };
}
