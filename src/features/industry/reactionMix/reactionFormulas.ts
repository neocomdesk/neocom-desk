import { materialModifier } from '@/engine/industry/materials';
import type { ReactionFormula } from '@/engine/industry/reactionMix';
import { FACILITY_PRESETS, resolveRigFit } from '@/engine/industry/types';
import type { CharacterBlueprint, IndustryJob } from '@/esi/endpoints';
import { toIndustryBlueprint } from '../blueprintCatalog';
import type { ActivityFacilityDefaults } from '../facilityDefaults';
import { planForOpportunityCandidate, type OpportunityRow } from '../opportunities';
import { ownedBlueprintQuantity } from '../ownedBlueprints';

export interface ReactionFormulaData {
  facilityDefaults: ActivityFacilityDefaults;
  ownedByCharacter: ReadonlyMap<number, readonly CharacterBlueprint[]>;
  runningJobs: ReadonlyMap<number, readonly IndustryJob[]>;
  dailyUnits: ReadonlyMap<string, number | null>;
}

export const salesKey = (row: OpportunityRow): string =>
  `${row.hub.regionId}:${row.candidate.catalogEntry.productTypeID}`;

export const formulaKey = (row: OpportunityRow): string =>
  `${row.candidate.characterId}:${row.candidate.blueprint.type_id}`;

function freeCopies(row: OpportunityRow, data: ReactionFormulaData): number {
  const { characterId, blueprint } = row.candidate;
  const stacks = (data.ownedByCharacter.get(characterId) ?? []).filter(
    (owned) => owned.type_id === blueprint.type_id
  );
  const itemIds = new Set(stacks.map((owned) => owned.item_id));
  const busy = (data.runningJobs.get(characterId) ?? []).filter(
    (job) => job.blueprint_id !== undefined && itemIds.has(job.blueprint_id)
  ).length;
  return Math.max(0, stacks.reduce((sum, b) => sum + ownedBlueprintQuantity(b), 0) - busy);
}

function formulaFor(row: OpportunityRow, data: ReactionFormulaData): ReactionFormula | null {
  const { candidate, result, hub } = row;
  const blueprint = toIndustryBlueprint(candidate.catalogEntry.blueprint);
  const product = blueprint.products[0];
  const dailyUnits = data.dailyUnits.get(salesKey(row));
  if (!product || dailyUnits === null || dailyUnits === undefined) return null;
  if (result.netRevenue === null || result.unpriceable) return null;

  const prices = new Map(result.materials.map((m) => [m.typeID, m.unitPrice]));
  const materials = blueprint.materials.flatMap(({ typeID, quantity }) => {
    const unitPrice = prices.get(typeID);
    return unitPrice === null || unitPrice === undefined
      ? []
      : [{ typeId: typeID, baseQuantity: quantity, unitPrice }];
  });
  if (materials.length !== blueprint.materials.length) return null;

  const plan = planForOpportunityCandidate(
    candidate,
    data.facilityDefaults,
    {},
    undefined,
    candidate.characterId,
    hub,
    row.defaultsFrom
  );
  return {
    key: formulaKey(row),
    characterId: candidate.characterId,
    productTypeId: product.typeID,
    copies: freeCopies(row, data),
    secondsPerRun: result.seconds,
    maxRunsPerJob: blueprint.maxProductionLimit ?? Number.MAX_SAFE_INTEGER,
    unitsPerRun: product.quantity,
    dailyUnits,
    materials,
    materialModifier: materialModifier(
      0,
      {
        facility: FACILITY_PRESETS[plan.facility],
        rigFit: resolveRigFit(plan),
        security: plan.security,
      },
      blueprint.rigScope
    ),
    feePerRun: result.jobFee.total + (result.hauling?.total ?? 0),
    revenuePerRun: result.netRevenue,
  };
}

export function reactionFormulas(
  rows: readonly OpportunityRow[],
  data: ReactionFormulaData
): { formulas: ReactionFormula[]; unpriced: number } {
  const byKey = new Map(rows.map((row) => [formulaKey(row), row]));
  const formulas: ReactionFormula[] = [];
  let unpriced = 0;
  for (const row of byKey.values()) {
    const formula = formulaFor(row, data);
    if (formula) formulas.push(formula);
    else unpriced += 1;
  }
  return { formulas, unpriced };
}
