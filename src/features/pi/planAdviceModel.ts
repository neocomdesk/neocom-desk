import { orderQuickWins, planTotals, slotNudge } from '@/engine/pi/planAdvice';
import { haulSummary, type HaulColony } from '@/engine/pi/planHaul';
import { planColonyAnchor } from './piPlanLink';
import { goalPlannerInput } from './goalPlannerModel';
import { PLANET_SLOTS_MAX, planetSlots } from './planetSlotsModel';
import { analyseColony } from './planAdvice/analyseColony';
import { adviceBase } from './planAdvice/base';
import { rankingFor } from './planAdvice/ranking';
import { colonySetup, rebuildFitOf } from './planAdvice/rebuild';
import type { ColonyWork, PlanAdvice, PlanAdviceInput, PlanColonyAdvice } from './planAdvice/types';

export { ASSUMED_RANKING_CC_LEVEL, ASSUMED_RANKING_LINK_COST } from './planAdvice/ranking';
export { hubBooks, type HubPrices } from './planAdvice/hubBooks';
export { recipeOf } from './planAdvice/rebuild';
export type {
  ColonySetup,
  PlanAdvice,
  PlanAdviceInput,
  PlanColonyAdvice,
  RankingBasis,
  RawRow,
} from './planAdvice/types';

const sharedAdvice = new WeakMap<PlanAdviceInput, { advice: PlanAdvice } | { error: unknown }>();

export function buildSharedPlanAdvice(input: PlanAdviceInput): PlanAdvice {
  let hit = sharedAdvice.get(input);
  if (!hit) {
    try {
      hit = { advice: buildPlanAdvice(input) };
    } catch (error) {
      hit = { error };
    }
    sharedAdvice.set(input, hit);
  }
  if ('error' in hit) throw hit.error;
  return hit.advice;
}

export function buildPlanAdvice(input: PlanAdviceInput): PlanAdvice {
  const { snapshot, preference } = input;
  const { pi } = snapshot;
  const { rows, built, books, haulHours } = adviceBase(input);

  const excluded: PlanAdvice['excluded'] = rows
    .filter((row) => row.advice === null)
    .map((row) => ({
      planetId: row.planetId,
      name: input.planetNames?.get(row.planetId) ?? null,
      reason: 'no-detail' as const,
    }));

  const work = new Map<number, ColonyWork>();
  const colonies: PlanColonyAdvice[] = built.map((row) => {
    const name = input.planetNames?.get(row.planetId) ?? null;
    const result = analyseColony(input, row);
    work.set(row.planetId, result);
    return {
      ...result.advice,
      name,
      anchor: planColonyAnchor(name, row.planetId),
      systemId: row.systemId,
      upgradeLevel: row.upgradeLevel,
      taxRate: row.taxRate,
      taxAssumed: row.taxAssumed,
      rebuildFit: rebuildFitOf(result.advice, row.upgradeLevel, pi),
      sells: result.sells,
      todayM3PerDay: result.todayM3PerDay,
      setup: colonySetup(row.advice, pi),
    };
  });

  const anchors = new Set<string>();
  for (const colony of colonies) {
    if (anchors.has(colony.anchor)) colony.anchor = `${colony.anchor}-${colony.planetId}`;
    anchors.add(colony.anchor);
  }

  const haulColonies: HaulColony[] = colonies.map((colony) => {
    const w = work.get(colony.planetId)!;
    const rebuilt = colony.rebuild.status === 'change' ? colony.rebuild.pick.m3PerDay : null;
    return {
      planetId: colony.planetId,
      m3PerDay: rebuilt ?? w.m3PerDay,
      todayM3PerDay: w.todayM3PerDay,
      route:
        input.market.kind === 'buyback'
          ? 'local'
          : (input.routesBySystem?.get(colony.systemId) ?? null),
    };
  });

  const ranking = rankingFor({ input, rows, books, pi, haulHours });
  const single = planetSlots(input.skills.interplanetaryConsolidation);
  const slots = snapshot.crew?.slots ?? {
    allowed: single.slots,
    max: PLANET_SLOTS_MAX,
    assumed: single.assumed,
  };

  return {
    preference,
    market: input.market,
    colonies,
    excluded,
    quickWins: orderQuickWins(colonies.flatMap((colony) => colony.quickWins)),
    totals: planTotals(colonies),
    haul: haulSummary({
      haulDays: input.cadence.haulDays,
      restartDays: input.cadence.restartDays,
      colonies: haulColonies,
    }),
    slots: slotNudge({
      used: snapshot.colonies.length,
      allowed: slots.allowed,
      maxSlots: slots.max,
      assumed: slots.assumed,
      bestOnePlanetGainPerDay: ranking.ranking.bestAnywherePerDay,
    }),
    recipes: ranking.ranking,
    recipesWithTagged: ranking.withTagged,
    recipeRows: ranking.rows,
    rawRows: ranking.rawRows,
    rawUnpriced: ranking.rawUnpriced,
    rankingBasis: ranking.basis,
    chainBasis: ranking.chain,
    chainColonies: goalPlannerInput(rows),
  };
}
