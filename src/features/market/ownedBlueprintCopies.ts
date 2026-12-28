import type { BlueprintCopy } from '@/engine/market/appraisalBlueprints';
import { ESI_REGISTRY } from '@/esi/registry';
import { fanOutAllCharacters } from '@/features/character/allCharactersFanOut';
import { loadCharacterBlueprints } from '@/features/industry/data';

export async function loadOwnedBlueprintCopies(): Promise<ReadonlyMap<number, BlueprintCopy[]>> {
  const { entries } = await fanOutAllCharacters({
    scope: ESI_REGISTRY.getCharacterBlueprints.scope,
    load: async ({ characterId }) =>
      (await loadCharacterBlueprints(characterId)).cached?.data ?? null,
  });
  const copies = new Map<number, BlueprintCopy[]>();
  for (const { type_id, runs, material_efficiency } of entries.flat()) {
    if (runs <= 0) continue;
    copies.set(type_id, [...(copies.get(type_id) ?? []), { runs, me: material_efficiency }]);
  }
  return copies;
}
