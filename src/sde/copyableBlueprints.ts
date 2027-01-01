import { loadBlueprints } from './loadSde';
import type { BlueprintMap } from './types';

let built: { source: BlueprintMap; ids: ReadonlySet<number> } | null = null;

export async function loadCopyableBlueprintTypeIds(): Promise<ReadonlySet<number>> {
  const source = await loadBlueprints();
  if (built?.source !== source) {
    const copyable = Object.entries(source).filter(
      ([, blueprint]) => blueprint.activity === 'manufacturing'
    );
    built = { source, ids: new Set(copyable.map(([typeId]) => Number(typeId))) };
  }
  return built.ids;
}
