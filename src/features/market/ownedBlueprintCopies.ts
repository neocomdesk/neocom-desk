import type { BlueprintCopy } from '@/engine/market/appraisalBlueprints';
import { ESI_REGISTRY } from '@/esi/registry';
import { fanOutAllCharacters } from '@/features/character/allCharactersFanOut';
import { heldCopies, loadCharacterBlueprints } from '@/features/industry/data';

export async function loadOwnedBlueprintCopies(): Promise<ReadonlyMap<number, BlueprintCopy[]>> {
  const { entries } = await fanOutAllCharacters({
    scope: ESI_REGISTRY.getCharacterBlueprints.scope,
    load: async ({ characterId }) =>
      (await loadCharacterBlueprints(characterId)).cached?.data ?? null,
  });
  return heldCopies(entries.flat());
}
