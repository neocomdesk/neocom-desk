import { salesTax } from '@/engine/industry/fees';
import { sum } from '@/engine/math';
import { rowFigures } from './appraisalRowFigures';
import { tradesOnFewDays, type ItemSales } from './haulingMarket';
import {
  planBlueprints,
  type BlueprintLine,
  type BlueprintLookup,
  type BlueprintPlan,
} from './appraisalBlueprints';
import { sellPlanMineralLedger, type ProducedMineral } from './sellPlanMinerals';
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
  sells?: BlueprintLine['sells'];
  copy?: BlueprintLine['copy'];
}

export type SlowReason = 'fewDays' | 'volume';

export type SellRoute =
  'build' | 'keep' | 'contract' | 'refine' | 'list' | 'sellNow' | 'turnIn' | 'wait';

export interface RefinedMineral {
  typeId: number;
  kept: number;
  surplus: number;
  to: 'list' | 'sellNow' | null;
}

export interface AppraisalSellGroups extends Record<SellRoute, AppraisalItem[]> {
  minerals: RefinedMineral[];
  slotsUsed: number;
  unsold: AppraisalItem[];
  slow: ReadonlyMap<AppraisalItem, SlowReason>;
  cleared: ReadonlySet<AppraisalItem>;
  figures: ReadonlyMap<AppraisalItem, SellPlanFigure>;
  toBuy: BlueprintPlan['toBuy'];
  total: number;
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
  reward: number;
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
): Pick<ListOption, 'route' | 'net'>[] {
  const asIs = list === null ? [] : [{ route: 'list' as const, net: list }];
  const refined = minerals === null ? [] : [{ route: 'refine' as const, net: minerals }];
  const refineFirst =
    minerals !== null &&
    (list === null || (minerals > list && clearsMinGain(minerals - list, list, minGain)));
  const base = fallback?.net ?? null;
  return (refineFirst ? [...refined, ...asIs] : [...asIs, ...refined]).filter(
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

function listingGain(item: AppraisalItem, fees: AppraisalNetFees, pricePercent: number) {
  const list = listingOf(item, fees, pricePercent).net;
  return list === null ? null : list - Math.max(instantNetOf(item, fees, pricePercent) ?? 0, 0);
}

function claimSpareSlots(
  minerals: readonly ProducedMineral[],
  slotTypes: Set<number>,
  { fees, pricePercent, freeSlots = null, minGain }: AppraisalSellPlanOptions
): ReadonlySet<number> {
  const claims = minerals.flatMap(({ mineral, kept }) => {
    const part = { ...mineral, quantity: mineral.quantity - kept };
    if (part.quantity === 0 || slotTypes.has(part.typeId)) return [];
    const gain = listingGain(part, fees, pricePercent);
    const instant = instantNetOf(part, fees, pricePercent);
    return gain !== null && gain > 0 && clearsMinGain(gain, instant, minGain)
      ? [{ typeId: part.typeId, gain }]
      : [];
  });
  const turnedAway = new Set<number>();
  for (const { typeId } of claims.sort((a, b) => b.gain - a.gain)) {
    if (freeSlots === null || slotTypes.size < freeSlots) slotTypes.add(typeId);
    else turnedAway.add(typeId);
  }
  return turnedAway;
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

interface PlanMarks {
  figures: Map<AppraisalItem, SellPlanFigure>;
  slow: Map<AppraisalItem, SlowReason>;
  cleared: Set<AppraisalItem>;
  slotTypes: ReadonlySet<number>;
  turnedAway: ReadonlySet<number>;
}

function placeMineral(
  groups: Record<'list' | 'sellNow' | 'unsold', AppraisalItem[]>,
  { mineral, kept }: ProducedMineral,
  { figures, slow, cleared, slotTypes, turnedAway }: PlanMarks,
  { fees, pricePercent, sales }: AppraisalSellPlanOptions
): RefinedMineral {
  const { typeId } = mineral;
  const surplus = mineral.quantity - kept;
  const placed = (to: RefinedMineral['to']) => ({ typeId, kept, surplus, to });
  if (surplus === 0) return placed(null);
  const joining = (route: 'list' | 'sellNow') => {
    const at = groups[route].findIndex((row) => row.typeId === typeId);
    const own = at === -1 ? undefined : groups[route][at];
    const quantity = surplus + (own?.quantity ?? 0);
    const walk = own?.buyWalk;
    const buyWalk = walk?.unsold ? { ...walk, unsold: walk.unsold + surplus } : undefined;
    return { at, own, row: { ...(own ?? mineral), quantity, buyWalk } };
  };

  const order = joining('list');
  const listNet = listingOf(order.row, fees, pricePercent).net;
  const listed =
    listNet !== null &&
    (order.own !== undefined ||
      (slotTypes.has(typeId) &&
        listNet > Math.max(instantNetOf(order.row, fees, pricePercent) ?? 0, 0)));
  const { at, own, row } = listed ? order : joining('sellNow');
  const instant = instantNetOf(row, fees, pricePercent);

  let figure: SellPlanFigure;
  if (listed) {
    const gain = instant === null ? null : listNet - instant;
    figure = { net: listNet, gain, reason: 'listed' };
  } else if (!instant) {
    if (!groups.unsold.some((other) => other.typeId === typeId)) groups.unsold.push(row);
    return placed(null);
  } else {
    figure = soldNowFigure(instant, listingOf(row, fees, pricePercent));
    if (turnedAway.has(typeId) && figure.reason === 'belowMin') {
      figure = { ...figure, reason: 'noSlot' };
    }
  }

  const rows = groups[listed ? 'list' : 'sellNow'];
  if (own) {
    rows[at] = row;
    slow.delete(own);
    if (cleared.has(own)) cleared.add(row);
  } else rows.push(row);
  figures.set(row, figure);
  const reason = listed ? slowReason(typeId, row.quantity, sales) : null;
  if (reason) slow.set(row, reason);
  return placed(listed ? 'list' : 'sellNow');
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
    lines.map(({ item, net, gain, sells, copy }) => {
      figures.set(item, { net, gain, reason, sells, copy });
      const slowness = sells && slowReason(sells.typeId, sells.quantity, options.sales);
      if (slowness) slow.set(item, slowness);
      return item;
    });
  for (const item of blueprints.keep) {
    const net = instantNetOf(item, fees, pricePercent) ?? 0;
    figures.set(item, { net, gain: null, reason: 'keep' });
  }

  const ledger = sellPlanMineralLedger(items, blueprints.toBuy, options.nameOf);
  const soldBy = (item: AppraisalItem, route: ListOption['route']) =>
    route === 'refine' ? ledger.spareOf(item) : [item];
  const reprocessed = (item: AppraisalItem, net: number, asIs: number | null) =>
    figures.set(item, { net, gain: asIs === null ? null : net - asIs, reason: 'reprocessed' });

  const turnedIn = (index: number, item: AppraisalItem, net: number) => {
    routes[index] = 'turnIn';
    figures.set(item, { net, gain: null, reason: 'turnIn' });
  };

  items.forEach((item, index) => {
    const row = rows[index];
    routes.push(null);
    const yieldsNothing = item.refine?.detail && ledger.outputsOf(item).length === 0;
    const refinable = row && !yieldsNothing ? row : null;
    const instant = instantNetOf(item, fees, pricePercent);
    const fallback = fallbackOf(instant, refinable && refineNetOf(refinable, 'buy', fees));
    const listing = listingOf(item, fees, pricePercent);
    const list = listing.net;
    const minerals = refinable && refineNetOf(refinable, 'sell', fees);
    const offered = listOptions(list, minerals, fallback, minGain).map((option): ListOption => {
      const reasons = soldBy(item, option.route).map((sold) =>
        slowReason(sold.typeId, sold.quantity, options.sales)
      );
      return { ...option, slow: reasons.find((reason) => reason !== null) ?? null };
    });
    const reward = row && turnIn ? appraisalRowTurnIn(row, 'buy', turnIn)?.reward.total : undefined;
    if (reward && reward > Math.max(fallback?.net ?? 0, ...offered.map(({ net }) => net))) {
      turnedIn(index, item, reward);
      return;
    }
    const asIs = instant === null && list === null ? null : Math.max(instant ?? 0, list ?? 0);
    const [preferred, ...others] = offered;
    if (preferred) {
      const options: ListCandidate['options'] = [preferred, ...others];
      candidates.push({ index, item, options, fallback, asIs, reward: reward ?? 0 });
      return;
    }
    if (fallback === null) return;
    routes[index] = fallback.route;
    if (fallback.route === 'refine') reprocessed(item, fallback.net, asIs);
    else figures.set(item, soldNowFigure(fallback.net, listing));
  });

  items.forEach((item, index) => {
    if (routes[index] === 'refine') ledger.add(item);
  });
  const slotTypes = new Set<number>();
  const listableOn = (part: AppraisalItem) => (listingGain(part, fees, pricePercent) ?? 0) > 0;
  const newOrders = (item: AppraisalItem, route: ListOption['route']) =>
    soldBy(item, route)
      .filter((sold) => route === 'list' || listableOn(sold))
      .map((sold) => sold.typeId)
      .filter((typeId) => !slotTypes.has(typeId));

  const gainOf = ({ options: [best], fallback }: ListCandidate) => best.net - (fallback?.net ?? 0);
  const ranked = candidates
    .map((candidate) => {
      const orders = newOrders(candidate.item, candidate.options[0].route).length;
      return { candidate, perOrder: gainOf(candidate) / Math.max(1, orders) };
    })
    .sort(
      (a, b) =>
        Number(a.candidate.options[0].slow !== null) -
          Number(b.candidate.options[0].slow !== null) || b.perOrder - a.perOrder
    );

  for (const { candidate } of ranked) {
    const { index, item, fallback, asIs, reward } = candidate;
    const fits = candidate.options.find(
      ({ route }) =>
        freeSlots === null || slotTypes.size + newOrders(item, route).length <= freeSlots
    );
    const chosen = fits ?? candidate.options[0];
    const gain = chosen.net - (fallback?.net ?? 0);
    if (fits) {
      for (const typeId of newOrders(item, fits.route)) slotTypes.add(typeId);
      if (fits.route === 'refine') ledger.add(item);
      routes[index] = fits.route;
      figures.set(item, {
        net: fits.net,
        gain: fits.route === 'refine' && asIs !== null ? fits.net - asIs : gain,
        reason: 'listed',
      });
    } else if (clearOut && reward > (fallback?.net ?? 0)) {
      turnedIn(index, item, reward);
    } else if (clearOut && fallback !== null) {
      routes[index] = fallback.route;
      cleared.add(item);
      if (fallback.route === 'refine') {
        ledger.add(item);
        reprocessed(item, fallback.net, asIs);
      } else figures.set(item, { net: fallback.net, gain, reason: 'noSlot' });
    } else {
      routes[index] = 'wait';
      const reason = chosen.route === 'refine' ? 'reprocessFirst' : 'listed';
      figures.set(item, { net: chosen.net, gain, reason });
    }
    if (chosen.route === 'list' && chosen.slow && !cleared.has(item)) slow.set(item, chosen.slow);
  }

  const { minerals, toBuy } = ledger.settle();
  const groups: AppraisalSellGroups = {
    sellNow: [],
    list: [],
    refine: [],
    turnIn: [],
    wait: [],
    build: blueprintLines(blueprints.build, 'build'),
    contract: blueprintLines(blueprints.contract, 'contract'),
    keep: blueprints.keep,
    toBuy,
    minerals: [],
    slotsUsed: 0,
    unsold: [],
    slow,
    cleared,
    figures,
    total: 0,
  };
  items.forEach((item, index) => {
    groups[routes[index] ?? 'unsold'].push(item);
  });
  const turnedAway = claimSpareSlots(minerals, slotTypes, options);
  const marks = { figures, slow, cleared, slotTypes, turnedAway };
  groups.minerals = minerals.map((mineral) => placeMineral(groups, mineral, marks, options));
  groups.slotsUsed = new Set(groups.list.map(({ typeId }) => typeId)).size;
  const { build, contract, list, sellNow, turnIn: handIn, wait } = groups;
  const sold = [build, contract, list, sellNow, handIn, wait].flat();
  groups.total =
    sum(sold.map((item) => figures.get(item)?.net ?? 0)) +
    blueprints.materialsCost -
    sum(toBuy.map((material) => material.cost));
  return groups;
}
