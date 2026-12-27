import {
  ICE_PRODUCT_TYPE_IDS,
  planOreBuy,
  type BuyableOre,
  type OreOrdering,
  type OreRoute,
} from './oreBuyPlan';
import { reprocessingTaxOn } from './refiningSetup';

type Amounts = Readonly<Record<number, number>>;

export interface ReprocessingRoute extends OreRoute {
  topUp: Record<number, number>;
}

interface ReprocessingPlanInput {
  needs: Amounts;
  ores: readonly BuyableOre[];
  ordering: OreOrdering;
  mineralPrices?: Amounts;
  directPrices?: Amounts;
  directVolumes?: Amounts;
  reprocessingTaxRate?: number;
}

export const isIce = (ore: Pick<BuyableOre, 'materials'>): boolean =>
  ore.materials.some((m) => ICE_PRODUCT_TYPE_IDS.has(m.typeId));

export const pickSide = (amounts: Amounts, ice: boolean): Record<number, number> =>
  Object.fromEntries(
    Object.entries(amounts).filter(([id]) => ICE_PRODUCT_TYPE_IDS.has(Number(id)) === ice)
  );

const valueOf = (amounts: Amounts, prices: Amounts) =>
  Object.entries(amounts).reduce((sum, [id, qty]) => sum + qty * (prices[Number(id)] ?? 0), 0);

function difference(from: Amounts, minus: Amounts): Record<number, number> {
  const left: Record<number, number> = {};
  for (const [id, qty] of Object.entries(from)) {
    const rest = qty - (minus[Number(id)] ?? 0);
    if (rest > 0) left[Number(id)] = rest;
  }
  return left;
}

function routeCovering(input: ReprocessingPlanInput, covered: Amounts): ReprocessingRoute {
  const route = planOreBuy({ ...input, needs: covered });
  return {
    ...route,
    leftovers: difference(route.refined, input.needs),
    topUp: difference(input.needs, route.refined),
  };
}

function planIce(input: ReprocessingPlanInput): ReprocessingRoute {
  const { needs, mineralPrices = {}, directPrices = {}, directVolumes = {} } = input;
  const all = routeCovering(input, needs);
  const score = (route: ReprocessingRoute) =>
    input.ordering === 'cost'
      ? route.cost +
        valueOf(route.topUp, directPrices) +
        reprocessingTaxOn(route.refined, mineralPrices, input.reprocessingTaxRate ?? 0)
      : route.volume + valueOf(route.topUp, directVolumes);
  const ids = Object.keys(needs)
    .map(Number)
    .filter((id) => !all.uncovered.includes(id));
  let best = all;
  for (let mask = 1; mask < 2 ** ids.length - 1; mask++) {
    const covered = Object.fromEntries(
      ids.filter((_, index) => mask & (1 << index)).map((id) => [id, needs[id]!])
    );
    const route = routeCovering(input, covered);
    const canBuyRest = ids.every((id) => !route.topUp[id] || directPrices[id]);
    if (canBuyRest && score(route) < score(best)) best = route;
  }
  return { ...best, uncovered: all.uncovered };
}

export function planReprocessing(input: ReprocessingPlanInput): ReprocessingRoute {
  const side = (ice: boolean): ReprocessingPlanInput => ({
    ...input,
    needs: pickSide(input.needs, ice),
    ores: input.ores.filter((ore) => isIce(ore) === ice),
  });
  const ore = side(false);
  const minerals = routeCovering(ore, ore.needs);
  const ice = planIce(side(true));
  return {
    purchases: [...minerals.purchases, ...ice.purchases],
    refined: { ...minerals.refined, ...ice.refined },
    leftovers: { ...minerals.leftovers, ...ice.leftovers },
    topUp: { ...minerals.topUp, ...ice.topUp },
    uncovered: [...minerals.uncovered, ...ice.uncovered],
    cost: minerals.cost + ice.cost,
    volume: minerals.volume + ice.volume,
  };
}
