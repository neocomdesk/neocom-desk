import type { HubOrder } from '@/engine/market/haulingMarket';
import { walkSellBook } from './depthPrice';
import type { BuyableOre, OreOrdering } from './oreBuyPlan';
import { isIce, pickSide, planReprocessing } from './reprocessingPlan';

export interface HubBook {
  orders: readonly HubOrder[];
  fetchedAt: number;
  truncated: boolean;
}

export interface BasketLine {
  typeId: number;
  units: number;
  volume: number;
}

export type QuoteProblem = 'failed' | 'noOrders' | 'short' | 'stale';

export interface HubQuoteLine extends BasketLine {
  cost: number | null;
  problem: QuoteProblem | null;
}

export interface HubQuote {
  hubId: string;
  lines: HubQuoteLine[];
  total: number | null;
  volume: number;
  fetchedAt: number | null;
  problem: QuoteProblem | null;
}

export interface HubQuoteRow extends HubQuote {
  delta: number | null;
  best: boolean;
}

interface HubBasketInput {
  needs: Readonly<Record<number, number>>;
  ores: readonly BuyableOre[];
  ordering: OreOrdering;
  mineralPrices: Readonly<Record<number, number>>;
  directPrices?: Readonly<Record<number, number>>;
  mineralVolume: Readonly<Record<number, number>>;
  buyAs: 'ore' | 'minerals';
  reprocessingTaxRate?: number;
}

export function hubBasket(input: HubBasketInput): BasketLine[] {
  const { needs, mineralVolume } = input;
  const mineral = ([typeId, units]: [string, number]): BasketLine => ({
    typeId: Number(typeId),
    units,
    volume: units * (mineralVolume[Number(typeId)] ?? 0),
  });
  if (input.buyAs === 'minerals') return Object.entries(needs).map(mineral);
  const route = planReprocessing({ ...input, directVolumes: mineralVolume });
  return [
    ...route.purchases.map(({ typeId, units, volume }) => ({ typeId, units, volume })),
    ...Object.entries(route.topUp).map(mineral),
  ];
}

export function hubBaskets(input: HubBasketInput, iceDirect: boolean | null): BasketLine[][] {
  if (input.buyAs === 'minerals') return [hubBasket(input)];
  const buyingDirect = (ice: boolean) =>
    hubBasket({ ...input, ores: input.ores.filter((ore) => isIce(ore) !== ice) });
  if (iceDirect !== null) return [buyingDirect(iceDirect)];
  const mixed = [true, false].every((ice) => Object.keys(pickSide(input.needs, ice)).length > 0);
  return [hubBasket(input), ...(mixed ? [buyingDirect(true), buyingDirect(false)] : [])];
}

export function bestQuote(quotes: readonly HubQuote[], ordering: OreOrdering): HubQuote {
  const complete = quotes.filter((q) => q.total !== null);
  if (ordering === 'cost') complete.sort((a, b) => a.total! - b.total!);
  return complete[0] ?? quotes[0]!;
}

const PROBLEM_ORDER: readonly QuoteProblem[] = ['failed', 'noOrders', 'short', 'stale'];

export function quoteBasket(input: {
  hubId: string;
  stationId: number;
  basket: readonly BasketLine[];
  books: ReadonlyMap<number, HubBook>;
  pricesFailed?: boolean;
  pricesStale?: boolean;
}): HubQuote {
  const ages: number[] = [];
  const lines = input.basket.map((line): HubQuoteLine => {
    const book = input.books.get(line.typeId);
    if (!book || book.truncated) return { ...line, cost: null, problem: 'failed' };
    ages.push(book.fetchedAt);
    const walk = walkSellBook(book.orders, input.stationId, line.units);
    if (!walk) return { ...line, cost: null, problem: 'noOrders' };
    if (!walk.covered) return { ...line, cost: null, problem: 'short' };
    return { ...line, cost: walk.avg * walk.filled, problem: null };
  });
  const found = new Set(lines.map((l) => l.problem));
  if (input.pricesFailed) found.add('failed');
  if (input.pricesStale) found.add('stale');
  const problem = PROBLEM_ORDER.find((p) => found.has(p)) ?? null;
  return {
    hubId: input.hubId,
    lines,
    total: problem ? null : lines.reduce((sum, l) => sum + l.cost!, 0),
    volume: lines.reduce((sum, l) => sum + l.volume, 0),
    fetchedAt: ages.length > 0 ? Math.min(...ages) : null,
    problem,
  };
}

export function compareQuotes(
  quotes: readonly HubQuote[],
  baselineHubId: string,
  now: number,
  maxAgeMs: number
): HubQuoteRow[] {
  const aged = quotes.map((q): HubQuote =>
    !q.problem && q.fetchedAt !== null && now - q.fetchedAt > maxAgeMs
      ? { ...q, problem: 'stale', total: null }
      : q
  );
  const totals = aged.flatMap((q) => (q.total === null ? [] : [q.total]));
  const lowest = totals.length > 0 ? Math.min(...totals) : null;
  const baseline = aged.find((q) => q.hubId === baselineHubId)?.total ?? null;
  return aged.map((q) => ({
    ...q,
    best: q.total !== null && q.total === lowest,
    delta:
      q.hubId !== baselineHubId && q.total !== null && baseline !== null
        ? q.total - baseline
        : null,
  }));
}
