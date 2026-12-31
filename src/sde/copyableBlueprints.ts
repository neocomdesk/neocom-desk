import { loadBlueprints } from './loadSde';

export async function loadCopyableBlueprintTypeIds(): Promise<ReadonlySet<number>> {
  const blueprints = await loadBlueprints();
  return new Set(
    Object.entries(blueprints)
      .filter(([, blueprint]) => blueprint.activity === 'manufacturing')
      .map(([typeId]) => Number(typeId))
  );
}
