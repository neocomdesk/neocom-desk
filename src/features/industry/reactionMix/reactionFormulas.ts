import { haulingCost } from '@/engine/industry/hauling';
import { materialModifier } from '@/engine/industry/materials';
import { evaluateSkillGate } from '@/engine/industry/skillGate';
import { sum } from '@/engine/math';
import type { ReactionFormula } from '@/engine/industry/reactionMix';
import { FACILITY_PRESETS, resolveRigFit, type SkillLevels } from '@/engine/industry/types';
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
  accountSkills: ReadonlyMap<number, SkillLevels>;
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
  return Math.max(0, sum(stacks.map(ownedBlueprintQuantity)) - busy);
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
    marketKey: salesKey(row),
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
    feePerRun:
      result.jobFee.total +
      (result.hauling
        ? haulingCost(
            result.hauling.rate,
            blueprint.materials.map(({ typeID, quantity }) => ({
              typeID,
              remainingQuantity: quantity,
            })),
            [product]
          ).total
        : 0),
    revenuePerRun: result.netRevenue,
  };
}

function canRun(row: OpportunityRow, data: ReactionFormulaData): boolean {
  const { characterId } = row.candidate;
  const skills = data.accountSkills.get(characterId);
  if (!skills) return true;
  return !evaluateSkillGate(
    row.candidate.catalogEntry.blueprint.skills,
    new Map([[characterId, skills]])
  ).gated;
}

export function reactionFormulas(
  rows: readonly OpportunityRow[],
  data: ReactionFormulaData
): { formulas: ReactionFormula[]; unpriced: number; unskilled: number } {
  const byKey = new Map(rows.map((row) => [formulaKey(row), row]));
  const formulas: ReactionFormula[] = [];
  let unpriced = 0;
  let unskilled = 0;
  for (const row of byKey.values()) {
    if (!canRun(row, data)) {
      unskilled += 1;
      continue;
    }
    const formula = formulaFor(row, data);
    if (formula) formulas.push(formula);
    else unpriced += 1;
  }
  return { formulas, unpriced, unskilled };
}
