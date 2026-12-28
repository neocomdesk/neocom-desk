import { rankRates } from './offerRows';
import { netProceeds } from '@/engine/loyalty/offerProfit';
import { useCallback, useState } from 'react';
import {
  detectOwnedStock,
  type OwnedStockPlacement,
  type OwnedStockSource,
} from '@/engine/industry/ownedStock';
import type { SkillLevels } from '@/engine/industry/types';
import { planShopping } from '@/engine/loyalty/planShopping';
import { subtractJobConsumption, type JobConsumption } from '@/engine/industry/jobConsumedStock';
import { lpRate } from '@/engine/loyalty/marketLpValue';
import {
  listingPays,
  planLpSpend,
  LIST_PREMIUM,
  type SellRoute,
  type SpendListing,
  type SpendCandidate,
  type SpendPlanResult,
} from '@/engine/loyalty/spendPlan';
import { multibuyText } from '@/engine/market/haulingPlan';
import { walkSellIntoBuys, type ReachableBuyOrder } from '@/engine/market/buyReach';
import type { HubOrder } from '@/engine/market/haulingMarket';
import { liveHubOrders, reachableBuyOrders } from '@/engine/market/liveBook';
import type { ResolvedStandings } from '@/engine/market/standings';
import { loadWalletBalance } from '@/features/character/wallet';
import { nameForType, type BlueprintCatalog } from '@/features/industry/blueprintCatalog';
import {
  resolveStockLocationNames,
  type OwnedStockSnapshot,
} from '@/features/industry/ownedStockDetection';
import { loadHubJumps } from '@/features/market/hubJumps';
import { loadLiveBooks, type LiveBook } from '@/features/market/liveBooks';
import type { TradeHub } from '@/market/hubs';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useLpValue } from './lpValue';
import { loadMarketLpValue } from './marketLpValue';
import type { LoyaltyOfferRow } from './offerRows';
import { buildCostOf, outputUnitsOf, resolveLoyaltyRowItem } from './offerRowDisplay';

export const SPEND_PLAN_CANDIDATES = 10;

export interface SalePart {
  route: SellRoute;
  units: number;
  value: number;
  unitPrice: number;
}

export interface CurrencySale {
  units: number;
  value: number;
  parts: SalePart[];
}

export interface CurrencyPlan {
  typeId: number;
  name: string;
  held: number;
  left: CurrencySale;
  result: SpendPlanResult;
}

export interface CurrencyPlanView {
  multibuy: string;
  currencies: CurrencyPlan[];
  rowsById: ReadonlyMap<number, LoyaltyOfferRow>;
}

export interface LpPlanView {
  multibuy: string;
  result: SpendPlanResult;
  rowsById: ReadonlyMap<number, LoyaltyOfferRow>;
  walletBalance: number | null;
  candidates: number;
  ownedPlacements: ReadonlyMap<number, readonly OwnedStockPlacement[]>;
  locationNames: ReadonlyMap<number, string>;
}

export type SpendPlanView = LpPlanView | CurrencyPlanView;

export function activeCharacterTurnIns(
  sources: readonly OwnedStockSource[],
  activeCharacterId: number | null,
  typeIds: ReadonlySet<number>,
  jobConsumption: readonly JobConsumption[] = []
): {
  owned: Map<number, number>;
  placements: Map<number, readonly OwnedStockPlacement[]>;
} {
  const owned = new Map<number, number>();
  const placements = new Map<number, readonly OwnedStockPlacement[]>();
  if (activeCharacterId === null) return { owned, placements };
  const own = sources.filter(
    (s) => s.characterId === activeCharacterId && s.corporationId === undefined
  );
  const { stock } = subtractJobConsumption(detectOwnedStock(own, typeIds), jobConsumption);
  for (const [typeId, entry] of stock) {
    owned.set(typeId, entry.quantity);
    placements.set(typeId, entry.placements);
  }
  return { owned, placements };
}

function rankable(row: LoyaltyOfferRow, instantRate: ReadonlyMap<number, number | null>) {
  return (
    (row.offer.lp_cost > 0 || row.currency !== null) &&
    (instantRate.get(row.offer.offer_id) ?? null) !== null
  );
}

export function onListBasis(
  rows: readonly LoyaltyOfferRow[],
  listRows: readonly LoyaltyOfferRow[]
): LoyaltyOfferRow[] {
  const listed = new Map(listRows.map((row) => [row.offer.offer_id, row]));
  return rows.map((row) => listed.get(row.offer.offer_id) ?? row);
}

function weekOfSales(sellsPerDay: number): number {
  return Math.floor(sellsPerDay * LISTING_DAYS);
}

function hasVolume(rows: readonly LoyaltyOfferRow[]): boolean {
  return rows.some((row) => row.sellsPerDay !== null);
}

function planCandidates(request: Request, currencyTypeId: number | null = null) {
  const rows = onListBasis(request.rows, request.listRows);
  const listRate = rankRates(rows);
  const rates = new Map(
    rows.map((row) => {
      const id = row.offer.offer_id;
      const sellable =
        weekOfSales(row.sellsPerDay ?? 0) >= (outputUnitsOf(row, request.catalog) ?? 1);
      const now = row.isBlueprint ? null : (request.instantRate.get(id) ?? null);
      const list = sellable ? (listRate.get(id) ?? null) : null;
      const listWins = list !== null && (now === null || list >= now * (1 + LIST_PREMIUM));
      return [id, listWins ? list : now] as const;
    })
  );
  return spendCandidates(rows, request.catalog, rates, currencyTypeId);
}

export function hasSpendCandidates(
  rows: readonly LoyaltyOfferRow[],
  instantRate: ReadonlyMap<number, number | null>
): boolean {
  return rows.some((row) => rankable(row, instantRate));
}

export function spendCandidates(
  rows: readonly LoyaltyOfferRow[],
  catalog: BlueprintCatalog | null,
  instantRate: ReadonlyMap<number, number | null>,
  currencyTypeId: number | null = null
): { candidate: SpendCandidate; row: LoyaltyOfferRow }[] {
  const rank = (row: LoyaltyOfferRow) => instantRate.get(row.offer.offer_id) ?? null;
  return rows
    .filter(
      (row) =>
        rankable(row, instantRate) &&
        (currencyTypeId === null
          ? row.offer.lp_cost > 0
          : row.currency?.item.typeId === currencyTypeId)
    )
    .sort((a, b) => rank(b)! - rank(a)!)
    .slice(0, SPEND_PLAN_CANDIDATES)
    .map((row) => ({
      row,
      candidate: {
        offerId: row.offer.offer_id,
        lpCost: currencyTypeId === null ? row.offer.lp_cost : row.currency!.item.quantity,
        iskCost: row.offer.isk_cost,
        buildCost: buildCostOf(row),
        requiredItems: row.requiredItems
          .filter((item) => item.typeId !== currencyTypeId)
          .map(({ typeId, quantity }) => ({ typeId, quantity })),
        outputTypeId: resolveLoyaltyRowItem(row).typeId,
        outputUnits: outputUnitsOf(row, catalog),
        outputPriceCeiling: row.revenueCheck?.ceiling ?? null,
        builds: row.isBlueprint,
      },
    }));
}

interface Args {
  corporationId: number;
  rows: readonly LoyaltyOfferRow[];
  instantRate: ReadonlyMap<number, number | null>;
  listRows: readonly LoyaltyOfferRow[];
  catalog: BlueprintCatalog | null;
  hub: TradeHub;
  skills: SkillLevels;
  standing: ResolvedStandings | undefined;
  playerLp: number | null;
  ownedStock: OwnedStockSnapshot;
  activeCharacterId: number | null;
  useOwn: boolean;
  currency: boolean;
}

export const LISTING_DAYS = 7;

interface Request extends Args {
  id: number;
  ownLpValue: number;
}

export function heldByActiveCharacter(
  rows: readonly LoyaltyOfferRow[],
  sources: readonly OwnedStockSource[],
  activeCharacterId: number | null
): { typeId: number; name: string; held: number }[] {
  const currencies = new Map(
    rows.flatMap((row) =>
      row.currency ? [[row.currency.item.typeId, row.currency.item.name] as const] : []
    )
  );
  const { owned } = activeCharacterTurnIns(sources, activeCharacterId, new Set(currencies.keys()));
  return [...currencies].flatMap(([typeId, name]) => {
    const held = owned.get(typeId) ?? 0;
    return held > 0 ? [{ typeId, name, held }] : [];
  });
}

async function loadPlanMarket(
  request: Request,
  requiredIds: ReadonlySet<number>,
  soldIds: ReadonlySet<number>
) {
  const { hub } = request;
  const station = { locationId: hub.stationId, systemId: hub.systemId };
  const books = new Map<number, LiveBook>();
  const [, jumps, wallet] = await Promise.all([
    loadLiveBooks(
      [...new Set([...requiredIds, ...soldIds])].map((typeId) => ({ hub, typeId })),
      (req, book) => {
        if (book !== 'failed') books.set(req.typeId, book);
      }
    ),
    loadHubJumps(hub.systemId),
    request.activeCharacterId === null
      ? Promise.resolve(null)
      : loadWalletBalance(request.activeCharacterId).catch(() => null),
  ]);
  const sellBooks = new Map<number, readonly HubOrder[]>();
  const buyBooks = new Map<number, readonly ReachableBuyOrder[]>();
  for (const [typeId, book] of books) {
    if (requiredIds.has(typeId)) sellBooks.set(typeId, liveHubOrders(book.orders));
    if (soldIds.has(typeId)) buyBooks.set(typeId, reachableBuyOrders(book.orders, station, jumps));
  }
  const { owned, placements } = activeCharacterTurnIns(
    request.ownedStock.sources,
    request.activeCharacterId,
    requiredIds
  );
  const listing = listingsOf(books, soldIds, onListBasis(request.rows, request.listRows), station);
  return { sellBooks, buyBooks, listing, owned, placements, wallet: wallet?.data ?? null };
}

function listingsOf(
  books: ReadonlyMap<number, LiveBook>,
  soldIds: ReadonlySet<number>,
  rows: readonly LoyaltyOfferRow[],
  station: { locationId: number }
): Map<number, SpendListing> {
  const currencies = new Set(rows.flatMap((row) => row.currency?.item.typeId ?? []));
  const perDay = new Map(rows.map((row) => [resolveLoyaltyRowItem(row).typeId, row.sellsPerDay]));
  const listings = new Map<number, SpendListing>();
  for (const typeId of soldIds) {
    const asks = liveHubOrders(books.get(typeId)?.orders ?? [])
      .filter((o) => !o.is_buy_order && o.location_id === station.locationId)
      .map((o) => o.price);
    if (asks.length === 0) continue;
    const daily = perDay.get(typeId) ?? null;
    if (daily === null && !currencies.has(typeId)) continue;
    listings.set(typeId, {
      price: Math.min(...asks),
      maxUnits: daily === null ? Infinity : weekOfSales(daily),
    });
  }
  return listings;
}

function saleOf(
  market: {
    buyBooks: ReadonlyMap<number, readonly ReachableBuyOrder[]>;
    listing: ReadonlyMap<number, SpendListing>;
  },
  typeId: number,
  units: number,
  request: Request
): CurrencySale {
  const bids = market.buyBooks.get(typeId) ?? [];
  const ask = market.listing.get(typeId);
  let listed = ask ? Math.max(0, Math.min(units, ask.maxUnits)) : 0;
  if (ask && listed > 0) {
    const walked = walkSellIntoBuys(bids, listed).revenue;
    if (walked > 0 && !listingPays(ask.price * listed, walked, request)) listed = 0;
  }
  const now = walkSellIntoBuys(bids, units - listed);
  const parts: SalePart[] = [];
  if (ask && listed > 0) {
    const value = netProceeds(ask.price * listed, 'order', request.skills, request.standing);
    parts.push({ route: 'list', units: listed, value, unitPrice: ask.price });
  }
  if (now.filled > 0) {
    const value = netProceeds(now.revenue, 'instant', request.skills, request.standing);
    parts.push({ route: 'now', units: now.filled, value, unitPrice: now.revenue / now.filled });
  }
  return {
    units: listed + now.filled,
    value: parts.reduce((sum, part) => sum + part.value, 0),
    parts,
  };
}

function instantUnitValue(
  bids: readonly ReachableBuyOrder[],
  units: number,
  request: Request
): number | null {
  const { filled, revenue } = walkSellIntoBuys(bids, units);
  if (filled === 0) return null;
  return netProceeds(revenue, 'instant', request.skills, request.standing) / filled;
}

function materialsToBuy(
  request: Request,
  planned: readonly { row: LoyaltyOfferRow; redemptions: number }[]
): string {
  const lines = planned.flatMap(({ row, redemptions }) =>
    row.build ? [{ times: redemptions, materials: row.build.materials }] : []
  );
  const ids = new Set(lines.flatMap((line) => line.materials.map((m) => m.typeID)));
  const owned = request.useOwn
    ? activeCharacterTurnIns(
        request.ownedStock.sources,
        request.activeCharacterId,
        ids,
        request.ownedStock.jobConsumption
      ).owned
    : new Map<number, number>();
  return multibuyText(
    planShopping(lines, owned).map(({ typeID, quantity }) => ({
      name: request.catalog ? nameForType(request.catalog, typeID) : `#${typeID}`,
      quantity,
    }))
  );
}

async function loadCurrencyPlan(request: Request): Promise<CurrencyPlanView> {
  const { hub } = request;
  const holdings = heldByActiveCharacter(
    request.rows,
    request.ownedStock.sources,
    request.activeCharacterId
  ).map((holding) => ({
    ...holding,
    picked: planCandidates(request, holding.typeId),
  }));
  const candidates = holdings.flatMap((h) => h.picked.map((p) => p.candidate));
  const requiredIds = new Set(candidates.flatMap((c) => c.requiredItems.map((i) => i.typeId)));
  const soldIds = new Set([
    ...candidates.flatMap((c) => (c.outputTypeId === null ? [] : [c.outputTypeId])),
    ...holdings.map((h) => h.typeId),
  ]);
  const market = await loadPlanMarket(request, requiredIds, soldIds);
  let wallet = market.wallet;
  const currencies = holdings.map(({ typeId, name, held, picked }) => {
    const result = planLpSpend({
      candidates: picked.map((p) => p.candidate),
      lpBalance: held,
      walletBalance: wallet,
      lpValue: lpRate(0, instantUnitValue(market.buyBooks.get(typeId) ?? [], held, request)),
      stationId: hub.stationId,
      sellBooks: market.sellBooks,
      buyBooks: market.buyBooks,
      listing: market.listing,
      owned: market.owned,
      skills: request.skills,
      standing: request.standing,
    });
    if (wallet !== null) wallet = Math.max(0, wallet - result.totals.purchases);
    for (const row of result.rows) {
      const { outputTypeId, outputUnits } = picked.find(
        (p) => p.candidate.offerId === row.offerId
      )!.candidate;
      const listed = market.listing.get(outputTypeId!);
      if (listed && row.route === 'list')
        market.listing.set(outputTypeId!, {
          ...listed,
          maxUnits: listed.maxUnits - outputUnits! * row.redemptions,
        });
    }
    const left = saleOf(market, typeId, result.lpLeft, request);
    const own = market.listing.get(typeId);
    const listed = left.parts.find((part) => part.route === 'list')?.units ?? 0;
    if (own) market.listing.set(typeId, { ...own, maxUnits: own.maxUnits - listed });
    return { typeId, name, held, left, result };
  });
  const rowsById = new Map(
    holdings.flatMap((h) => h.picked.map((p) => [p.row.offer.offer_id, p.row]))
  );
  return {
    currencies,
    rowsById,
    multibuy: materialsToBuy(
      request,
      currencies.flatMap(({ result }) =>
        result.rows.map((line) => ({
          row: rowsById.get(line.offerId)!,
          redemptions: line.redemptions,
        }))
      )
    ),
  };
}

async function loadSpendPlan(request: Request): Promise<SpendPlanView> {
  if (!hasVolume(request.listRows) && request.listRows.some((row) => row.isBlueprint))
    throw new Error('daily sales not loaded');
  if (request.currency) return loadCurrencyPlan(request);
  const picked = planCandidates(request);
  const { hub } = request;
  const requiredIds = new Set(
    picked.flatMap((p) => p.candidate.requiredItems.map((i) => i.typeId))
  );
  const outputIds = new Set(
    picked.flatMap((p) => (p.candidate.outputTypeId === null ? [] : [p.candidate.outputTypeId]))
  );
  const [{ sellBooks, buyBooks, listing, owned, placements, wallet: walletBalance }, market] =
    await Promise.all([
      loadPlanMarket(request, requiredIds, outputIds),
      request.ownLpValue > 0
        ? Promise.resolve(null)
        : loadMarketLpValue(request.corporationId, hub, { basis: 'buy' }).catch(() => null),
    ]);
  const result = planLpSpend({
    candidates: picked.map((p) => p.candidate),
    lpBalance: request.playerLp ?? 0,
    walletBalance,
    lpValue: lpRate(request.ownLpValue, market),
    stationId: hub.stationId,
    sellBooks,
    buyBooks,
    listing,
    owned,
    skills: request.skills,
    standing: request.standing,
  });
  const usedPlacements = result.rows.flatMap((row) =>
    row.turnIns.flatMap((line) => (line.owned > 0 ? (placements.get(line.typeId) ?? []) : []))
  );
  const locationNames =
    usedPlacements.length === 0
      ? new Map<number, string>()
      : await resolveStockLocationNames(usedPlacements).catch(() => new Map<number, string>());
  const rowsById = new Map(picked.map((p) => [p.row.offer.offer_id, p.row]));
  return {
    result,
    rowsById,
    multibuy: materialsToBuy(
      request,
      result.rows.map((line) => ({
        row: rowsById.get(line.offerId)!,
        redemptions: line.redemptions,
      }))
    ),
    walletBalance,
    candidates: picked.length,
    ownedPlacements: placements,
    locationNames,
  };
}

export interface SpendPlanState {
  plan: AsyncLoad<SpendPlanView>;
  open: boolean;
  run: () => void;
  close: () => void;
}

export function useSpendPlan(args: Args): SpendPlanState {
  useHydratedStore(useLpValue);
  const ownLpValue = useLpValue((s) => s.value);
  const [request, setRequest] = useState<Request | null>(null);
  if (
    request !== null &&
    (request.activeCharacterId !== args.activeCharacterId ||
      request.hub.id !== args.hub.id ||
      request.playerLp !== args.playerLp ||
      request.useOwn !== args.useOwn ||
      request.currency !== args.currency ||
      request.corporationId !== args.corporationId)
  ) {
    setRequest(null);
  } else if (request !== null && !hasVolume(request.listRows) && hasVolume(args.listRows)) {
    setRequest({ ...request, rows: args.rows, listRows: args.listRows, id: request.id + 1 });
  }
  const loader = useCallback(
    () => (request === null ? Promise.reject(new Error('idle')) : loadSpendPlan(request)),
    [request]
  );
  const plan = useKeyedLoad(request === null ? null : String(request.id), loader);
  const run = () => setRequest((prev) => ({ ...args, ownLpValue, id: (prev?.id ?? 0) + 1 }));
  const close = () => setRequest(null);
  return { plan, open: request !== null, run, close };
}
