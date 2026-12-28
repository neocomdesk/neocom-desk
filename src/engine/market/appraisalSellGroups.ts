import { salesTax } from '@/engine/industry/fees';
import { reprocessingYield, type ReprocessingMaterial } from '@/engine/industry/reprocessing';
import { rowFigures } from './appraisalRowFigures';
import { tradesOnFewDays, type ItemSales } from './haulingMarket';
import {
  planBlueprints,
  type BlueprintLine,
  type BlueprintLookup,
  type BlueprintPlan,
  type MaterialToBuy,
} from './appraisalBlueprints';
import { buildRefineBreakdown, type RefineMineralLine } from './refineBreakdown';
import {
  appraisalUndercut,
  buildAppraisal,
  brokerFeeFor,
  instantNetOf,
  listNetOf,
  type Appraisal,
  type AppraisalItem,
  type AppraisalNetFees,
  type AppraisalRow,
  type RefineBasis,
} from './appraisal';
import { turnInReward, type TurnInOffer, type TurnInReward } from './turnIn';

export const SLOW_SELL_DAYS = 7;

export interface MinListGain {
  unit: 'isk' | 'pct';
  value: number;
}

export interface AppraisalSellPlanOptions {
  fees: AppraisalNetFees;
  pricePercent: number;
  turnIn?: AppraisalTurnInLookup | null;
  freeSlots?: number | null;
  minGain?: MinListGain;
  clearOut?: boolean;
  blueprints?: BlueprintLookup | null;
  sales?: ((typeId: number) => ItemSales | null) | null;
  nameOf?: ((typeId: number) => string | undefined) | null;
}

export type SellPlanReason =
  | 'listed'
  | 'reprocessed'
  | 'reprocessFirst'
  | 'listLess'
  | 'belowMin'
  | 'noSlot'
  | 'noSellOrders'
  | 'noRoomAboveBuy'
  | 'turnIn'
  | 'build'
  | 'contract'
  | 'keep';

export interface SellPlanFigure {
  net: number;
  gain: number | null;
  reason: SellPlanReason;
}

export type SlowReason = 'fewDays' | 'volume';

export type SellRoute =
  'build' | 'keep' | 'contract' | 'refine' | 'list' | 'sellNow' | 'turnIn' | 'wait';

export interface RefinedMineral {
  typeId: number;
  kept: number;
  surplus: number;
  listed: boolean;
}

export interface AppraisalSellGroups extends Record<SellRoute, AppraisalItem[]> {
  minerals: RefinedMineral[];
  slotsUsed: number;
  unsold: AppraisalItem[];
  slow: ReadonlyMap<AppraisalItem, SlowReason>;
  cleared: ReadonlySet<AppraisalItem>;
  figures: ReadonlyMap<AppraisalItem, SellPlanFigure>;
  toBuy: BlueprintPlan['toBuy'];
}

export interface AppraisalTurnInLookup<O extends TurnInOffer = TurnInOffer> {
  offerFor: (typeId: number) => O | null;
  contributedTo?: (objectiveId: string) => number | null;
}

export interface AppraisalRowTurnIn<O extends TurnInOffer = TurnInOffer> {
  offer: O;
  reward: TurnInReward;
  sellNow: number;
  over: number;
  beats: boolean;
}

export function appraisalRowTurnIn<O extends TurnInOffer>(
  row: AppraisalRow,
  refineBasis: RefineBasis,
  lookup: AppraisalTurnInLookup<O>
): AppraisalRowTurnIn<O> | null {
  const offer = lookup.offerFor(row.typeId);
  if (offer === null) return null;
  const reward = turnInReward(offer, row.quantity, lookup.contributedTo?.(offer.objectiveId) ?? 0);
  if (reward.quantity === 0 || reward.total <= 0) return null;
  const sold = Math.min(reward.quantity, row.buyWalk?.filled ?? reward.quantity);
  const sellNow = row.buyEach === null ? 0 : row.buyEach * sold;
  const { verdict, withLeftover } = rowFigures(row, refineBasis, null).refine;
  const beatsRefine = verdict !== 'refine' || reward.total > (withLeftover ?? 0);
  return {
    offer,
    reward,
    sellNow,
    over: reward.total - sellNow,
    beats: reward.total > sellNow && beatsRefine,
  };
}

type Fallback = { route: 'refine' | 'sellNow'; net: number } | null;

interface ListOption {
  route: 'refine' | 'list';
  net: number;
  slow: SlowReason | null;
}

interface ListCandidate {
  index: number;
  item: AppraisalItem;
  options: [ListOption, ...ListOption[]];
  fallback: Fallback;
  asIs: number | null;
}

function refineNetOf(
  row: AppraisalRow,
  side: Exclude<RefineBasis, 'split'>,
  fees: AppraisalNetFees
): number | null {
  const { withLeftover } = rowFigures(row, side, null).refine;
  if (withLeftover === undefined) return null;
  const { accountingLevel, standing } = fees;
  const broker = side === 'buy' ? 0 : brokerFeeFor(withLeftover, fees);
  return (
    withLeftover - salesTax(withLeftover, accountingLevel, standing.feeDiscountFactor) - broker
  );
}

function outputsOf({ refine, quantity }: AppraisalItem): ReprocessingMaterial[] {
  const detail = refine?.detail;
  if (!detail) return [];
  const { portionSize, materials, efficiency } = detail;
  return reprocessingYield({ portionSize, materials, efficiency, units: quantity }).outputs;
}

function fallbackOf(instant: number | null, refine: number | null): Fallback {
  if (refine !== null && refine > (instant ?? 0)) return { route: 'refine', net: refine };
  return instant === null ? null : { route: 'sellNow', net: instant };
}

function clearsMinGain(gain: number, baseline: number | null, minGain: MinListGain | undefined) {
  if (minGain === undefined || baseline === null) return true;
  if (minGain.unit === 'isk') return gain >= minGain.value;
  return baseline <= 0 || (gain / baseline) * 100 >= minGain.value;
}

function listOptions(
  list: number | null,
  minerals: number | null,
  fallback: Fallback,
  minGain: MinListGain | undefined
): { route: 'refine' | 'list'; net: number }[] {
  const options: { route: 'refine' | 'list'; net: number }[] = [];
  if (list !== null) options.push({ route: 'list', net: list });
  if (minerals !== null) {
    const beatsList =
      list === null || (minerals > list && clearsMinGain(minerals - list, list, minGain));
    options.splice(beatsList ? 0 : options.length, 0, { route: 'refine', net: minerals });
  }
  const base = fallback?.net ?? null;
  return options.filter(
    ({ net }) => net > Math.max(base ?? 0, 0) && clearsMinGain(net - (base ?? 0), base, minGain)
  );
}

export function daysToClear(quantity: number, perDay: number): number | null {
  return perDay > 0 ? Math.ceil(quantity / perDay) : null;
}

function slowReason(
  typeId: number,
  quantity: number,
  sales: AppraisalSellPlanOptions['sales']
): SlowReason | null {
  const sold = sales?.(typeId) ?? null;
  if (sold === null) return null;
  if (tradesOnFewDays(sold)) return 'fewDays';
  return quantity > sold.perDay * SLOW_SELL_DAYS ? 'volume' : null;
}

function listingOf(item: AppraisalItem, fees: AppraisalNetFees, pricePercent: number) {
  const undercut = appraisalUndercut(item);
  const net = undercut?.atOrBelowBuy === false ? listNetOf(item, fees, pricePercent) : null;
  return { undercut, net };
}

function soldNowFigure(
  net: number,
  { undercut, net: list }: ReturnType<typeof listingOf>
): SellPlanFigure {
  if (list === null) {
    const reason = undercut === null ? 'noSellOrders' : 'noRoomAboveBuy';
    return { net, gain: null, reason };
  }
  const gain = list - net;
  return { net, gain, reason: gain > 0 ? 'belowMin' : 'listLess' };
}

function mineralsOf(
  lines: readonly RefineMineralLine[],
  toBuy: readonly MaterialToBuy[],
  ordered: ReadonlySet<number>
): { minerals: RefinedMineral[]; toBuy: MaterialToBuy[] } {
  const found = new Map<number, RefinedMineral>(
    lines.map(({ typeId, quantity }) => [
      typeId,
      { typeId, kept: 0, surplus: quantity, listed: ordered.has(typeId) },
    ])
  );
  const stillToBuy: MaterialToBuy[] = [];
  for (const material of toBuy) {
    const mineral = found.get(material.typeId);
    const kept = Math.min(material.quantity, mineral?.surplus ?? 0);
    if (mineral && kept > 0) {
      found.set(material.typeId, { ...mineral, kept, surplus: mineral.surplus - kept });
    }
    const quantity = material.quantity - kept;
    if (quantity > 0) {
      const cost = (material.cost * quantity) / material.quantity;
      stillToBuy.push({ ...material, quantity, cost });
    }
  }
  return { minerals: [...found.values()], toBuy: stillToBuy };
}

interface PlanMarks {
  figures: Map<AppraisalItem, SellPlanFigure>;
  slow: Map<AppraisalItem, SlowReason>;
  cleared: Set<AppraisalItem>;
}

function addMineralRows(
  groups: AppraisalSellGroups,
  { figures, slow, cleared }: PlanMarks,
  lines: readonly RefineMineralLine[],
  { fees, pricePercent, clearOut, nameOf, sales }: AppraisalSellPlanOptions
): void {
  for (const { typeId, surplus, listed } of groups.minerals) {
    const rows = groups[listed ? 'list' : 'sellNow'];
    const at = rows.findIndex((row) => row.typeId === typeId);
    const own = rows[at];
    const name = own?.name ?? nameOf?.(typeId);
    const price = lines.find((line) => line.typeId === typeId);
    if (surplus === 0 || name === undefined || !price) continue;
    const part = { typeId, name, quantity: surplus, buy: price.buyPrice, sell: price.sellPrice };
    const listing = listingOf(part, fees, pricePercent);
    const instant = instantNetOf(part, fees, pricePercent);
    const net = listed ? listing.net : instant;
    if (net === null) continue;
    let figure: SellPlanFigure = listed
      ? { net, gain: instant === null ? null : net - instant, reason: 'listed' }
      : soldNowFigure(net, listing);
    if (clearOut && figure.reason === 'belowMin') figure = { ...figure, reason: 'noSlot' };
    const row = own ? { ...own, quantity: own.quantity + surplus } : part;
    const before = own && figures.get(own);
    if (before) {
      const gain =
        before.gain === null && figure.gain === null
          ? null
          : (before.gain ?? 0) + (figure.gain ?? 0);
      figure = { ...before, net: before.net + figure.net, gain };
    }
    figures.set(row, figure);
    const reason = (own && slow.get(own)) ?? slowReason(typeId, surplus, sales);
    if (reason) slow.set(row, reason);
    if (own) {
      rows[at] = row;
      if (cleared.has(own)) cleared.add(row);
    } else rows.push(row);
  }
}

export function appraisalSellGroups(
  appraisal: Pick<Appraisal, 'items'>,
  options: AppraisalSellPlanOptions
): AppraisalSellGroups {
  const { fees, pricePercent, turnIn, freeSlots = null, clearOut = false, minGain } = options;
  const routes: (SellRoute | null)[] = [];
  const cleared = new Set<AppraisalItem>();
  const figures = new Map<AppraisalItem, SellPlanFigure>();
  const candidates: ListCandidate[] = [];
  const slow = new Map<AppraisalItem, SlowReason>();

  const blueprints = planBlueprints(
    appraisal.items,
    options.blueprints ?? (() => null),
    fees,
    pricePercent,
    clearOut
  );
  const { items, rows } = buildAppraisal(blueprints.rest, pricePercent);
  const blueprintLines = (lines: readonly BlueprintLine[], reason: 'build' | 'contract') =>
    lines.map(({ item, net, gain }) => {
      figures.set(item, { net, gain, reason });
      return item;
    });
  for (const item of blueprints.keep) {
    const net = instantNetOf(item, fees, pricePercent) ?? 0;
    figures.set(item, { net, gain: null, reason: 'keep' });
  }

  const need = new Map(blueprints.toBuy.map((m) => [m.typeId, m.quantity]));
  const neededOf = (typeId: number) => need.get(typeId) ?? 0;
  const reprocessed = (item: AppraisalItem, net: number, asIs: number | null) =>
    figures.set(item, { net, gain: asIs === null ? null : net - asIs, reason: 'reprocessed' });

  items.forEach((item, index) => {
    const row = rows[index];
    routes.push(null);
    const instant = instantNetOf(item, fees, pricePercent);
    const fallback = fallbackOf(instant, row ? refineNetOf(row, 'buy', fees) : null);
    const listing = listingOf(item, fees, pricePercent);
    const list = listing.net;
    const minerals = row ? refineNetOf(row, 'sell', fees) : null;
    const reward = row && turnIn ? appraisalRowTurnIn(row, 'buy', turnIn)?.reward : undefined;
    if (reward && reward.total > Math.max(list ?? 0, minerals ?? 0, fallback?.net ?? 0)) {
      routes[index] = 'turnIn';
      figures.set(item, { net: reward.total, gain: null, reason: 'turnIn' });
      return;
    }
    const asIs = instant === null && list === null ? null : Math.max(instant ?? 0, list ?? 0);
    const listable = listOptions(list, minerals, fallback, minGain).map((option): ListOption => {
      const outputs = option.route === 'refine' ? outputsOf(item) : [];
      const sold =
        outputs.length === 0 ? [item] : outputs.filter((o) => o.quantity > neededOf(o.typeId));
      const reasons = sold.map((s) => slowReason(s.typeId, s.quantity, options.sales));
      return { ...option, slow: reasons.find((reason) => reason !== null) ?? null };
    });
    const [preferred, ...others] = listable;
    if (preferred) {
      candidates.push({ index, item, options: [preferred, ...others], fallback, asIs });
      return;
    }
    if (fallback === null) return;
    routes[index] = fallback.route;
    if (fallback.route === 'refine') reprocessed(item, fallback.net, asIs);
    else figures.set(item, soldNowFigure(fallback.net, listing));
  });

  const gainOf = ({ options: [best], fallback }: ListCandidate) => best.net - (fallback?.net ?? 0);
  const ranked = [...candidates].sort(
    (a, b) =>
      Number(a.options[0].slow !== null) - Number(b.options[0].slow !== null) ||
      gainOf(b) - gainOf(a)
  );
  const ordered = new Set<number>();
  const produced = new Map<number, number>();
  const producedOf = (typeId: number) => produced.get(typeId) ?? 0;
  const produce = (item: AppraisalItem) => {
    for (const { typeId, quantity } of outputsOf(item)) {
      produced.set(typeId, producedOf(typeId) + quantity);
    }
  };
  items.forEach((item, index) => {
    if (routes[index] === 'refine') produce(item);
  });
  const newOrders = (item: AppraisalItem, route: ListOption['route']) => {
    const outputs = route === 'refine' ? outputsOf(item) : [];
    const sold =
      outputs.length === 0
        ? [item]
        : outputs.filter((o) => producedOf(o.typeId) + o.quantity > neededOf(o.typeId));
    return sold.map((s) => s.typeId).filter((typeId) => !ordered.has(typeId));
  };
  for (const candidate of ranked) {
    const { index, item, fallback, asIs } = candidate;
    const fits = candidate.options.find(
      ({ route }) => freeSlots === null || ordered.size + newOrders(item, route).length <= freeSlots
    );
    const chosen = fits ?? candidate.options[0];
    const gain = chosen.net - (fallback?.net ?? 0);
    if (fits) {
      for (const typeId of newOrders(item, fits.route)) ordered.add(typeId);
      if (fits.route === 'refine') produce(item);
      routes[index] = fits.route;
      figures.set(item, {
        net: fits.net,
        gain: fits.route === 'refine' && asIs !== null ? fits.net - asIs : gain,
        reason: 'listed',
      });
    } else if (clearOut && fallback !== null) {
      routes[index] = fallback.route;
      cleared.add(item);
      if (fallback.route === 'refine') {
        produce(item);
        reprocessed(item, fallback.net, asIs);
      } else figures.set(item, { net: fallback.net, gain, reason: 'noSlot' });
    } else {
      routes[index] = 'wait';
      const reason = chosen.route === 'refine' ? 'reprocessFirst' : 'listed';
      figures.set(item, { net: chosen.net, gain, reason });
    }
    if (chosen.slow && !cleared.has(item)) slow.set(item, chosen.slow);
  }

  const groups: AppraisalSellGroups = {
    sellNow: [],
    list: [],
    refine: [],
    turnIn: [],
    wait: [],
    build: blueprintLines(blueprints.build, 'build'),
    contract: blueprintLines(blueprints.contract, 'contract'),
    keep: blueprints.keep,
    toBuy: [],
    minerals: [],
    slotsUsed: ordered.size,
    unsold: [],
    slow,
    cleared,
    figures,
  };
  items.forEach((item, index) => {
    groups[routes[index] ?? 'unsold'].push(item);
  });
  const refined = items.flatMap((_, i) => (routes[i] === 'refine' ? [i] : []));
  const { minerals: lines } = buildRefineBreakdown({
    appraisal: { items: refined.map((i) => items[i]!), rows: refined.map((i) => rows[i]!) },
    pricePercent,
    taxRate: 0,
  });
  const planned = { ...groups, ...mineralsOf(lines, blueprints.toBuy, ordered) };
  addMineralRows(planned, { figures, slow, cleared }, lines, options);
  return planned;
}
