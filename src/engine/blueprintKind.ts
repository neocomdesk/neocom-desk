import type { EngineAsset } from './assetTree';

export type BlueprintKind = 'original' | 'copy';

export function assetBlueprintKind(
  asset: Pick<EngineAsset, 'type_id' | 'is_blueprint_copy'>,
  blueprintTypeIds: ReadonlySet<number> | null
): BlueprintKind | null {
  if (asset.is_blueprint_copy) return 'copy';
  if (blueprintTypeIds?.has(asset.type_id)) return 'original';
  return null;
}

interface ContractLine {
  type_id: number;
  raw_quantity?: number;
  runs?: number;
}

export function statedBlueprintKind(line: Omit<ContractLine, 'type_id'>): BlueprintKind | null {
  if (line.raw_quantity === -2 || line.runs !== undefined) return 'copy';
  return line.raw_quantity === -1 ? 'original' : null;
}

export type UnpricedBlueprintKind = 'copy' | 'unstated';

export type ContractLineBlueprintKind = 'original' | UnpricedBlueprintKind;

export function isUnpricedBlueprint(
  kind: ContractLineBlueprintKind | null
): kind is UnpricedBlueprintKind {
  return kind === 'copy' || kind === 'unstated';
}

export function contractLineBlueprintKind(
  line: ContractLine,
  copyableBlueprintIds: ReadonlySet<number>
): ContractLineBlueprintKind | null {
  const stated = statedBlueprintKind(line);
  if (stated === 'copy') return 'copy';
  if (!copyableBlueprintIds.has(line.type_id)) return null;
  return stated ?? 'unstated';
}

export function isCopyableBlueprintName(name: string): boolean {
  return name.endsWith(' Blueprint');
}

export function mayBeBlueprintName(name: string): boolean {
  return / (Blueprint|Formula)$/.test(name);
}
