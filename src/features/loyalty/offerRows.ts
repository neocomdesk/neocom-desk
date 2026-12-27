import type { LoyaltyStoreOffer } from '@/esi/endpoints';
import type { LpStoreVolume } from '@/features/loyalty/lpStoreVolume';
import {
  nameForType,
  toIndustryBlueprint,
  type BlueprintCatalog,
} from '@/features/industry/blueprintCatalog';
import { characterModifiers } from '@/engine/industry/characterModifiers';
import { buildVsBuy } from '@/engine/industry/buildVsBuy';
import { FACILITY_PRESETS } from '@/engine/industry/types';
import type { LiquidationBasis } from '@/engine/industry/ownedStockSale';
import type {
  AdjustedPrices,
  BuildResult,
  HubPrices,
  MaterialSourcingMap,
  SkillLevels,
} from '@/engine/industry/types';
import type { ResolvedStandings } from '@/engine/market/standings';
import {
  checkListedPrice,
  type ListedPriceCheck,
  type TradedPrices,
} from '@/engine/market/tradedPriceCheck';
import { currencyWorth, storeCurrencies, type CurrencyWorth } from '@/engine/loyalty/storeCurrency';
import {
  loyaltyOfferProfit,
  rankByIskPerLp,
  type LoyaltyOfferProfit,
} from '@/engine/loyalty/offerProfit';

export interface RequiredItemLine {
  typeId: number;
  name: string;
  quantity: number;
  unitPrice: number | null;
  owned?: number | null;
  held?: number;
}

export interface LoyaltyOfferRow {
  offer: LoyaltyStoreOffer;
  itemName: string;
  isBlueprint: boolean;
  productTypeId: number | null;
  productName: string | null;
  build: BuildResult | null;
  profit: LoyaltyOfferProfit;
  sellsPerDay: number | null;
  requiredItems: RequiredItemLine[];
  requiredItemsCost: number | null;
  revenueCheck: ListedPriceCheck | null;
  currency: CurrencyWorth<RequiredItemLine> | null;
}

export interface LoyaltyOfferComputeInputs {
  ownedItems?: ReadonlyMap<number, number>;
  offers: readonly LoyaltyStoreOffer[];
  catalog: BlueprintCatalog;
  hubPrices: HubPrices;
  adjustedPrices: AdjustedPrices | null;
  systemCostIndex: number | null;
  regionalTaxPct?: number;
  skills: SkillLevels;
  materialSourcing: MaterialSourcingMap | undefined;
  itemNames?: ReadonlyMap<number, string>;
  revenueHubPrices?: HubPrices;
  liquidationBasis: LiquidationBasis;
  standing?: ResolvedStandings;
  useOwn?: boolean;
  playerLp: number | null;
  sellsPerDayByType?: LpStoreVolume | null;
  tradedPrices?: ReadonlyMap<number, TradedPrices> | null;
}

function checkedRevenuePrice(
  inputs: LoyaltyOfferComputeInputs,
  typeId: number
): ListedPriceCheck | null {
  const listed = (inputs.revenueHubPrices ?? inputs.hubPrices)[typeId];
  return listed === undefined ? null : checkListedPrice(listed, inputs.tradedPrices?.get(typeId));
}

function sellsPerDayOf(
  volume: LpStoreVolume | null | undefined,
  typeId: number | null
): number | null {
  if (!volume || typeId === null) return null;
  return volume[typeId] ?? 0;
}

function sumRequiredItemsCost(requiredItems: readonly RequiredItemLine[]): number | null {
  let total = 0;
  for (const item of requiredItems) {
    const toBuy = Math.max(0, item.quantity - (item.held ?? 0));
    if (toBuy === 0) continue;
    if (item.unitPrice === null) return null;
    total += item.unitPrice * toBuy;
  }
  return total;
}

function resolveRequiredItems(
  offer: LoyaltyStoreOffer,
  hubPrices: HubPrices,
  catalog: BlueprintCatalog,
  itemNames: ReadonlyMap<number, string> | undefined,
  ownedItems: ReadonlyMap<number, number> | undefined
): RequiredItemLine[] {
  return offer.required_items.map((req) => ({
    typeId: req.type_id,
    name: itemNames?.get(req.type_id) ?? nameForType(catalog, req.type_id),
    quantity: req.quantity,
    unitPrice: hubPrices[req.type_id] ?? null,
    ...(ownedItems && { owned: ownedItems.get(req.type_id) ?? 0 }),
  }));
}

function computeBlueprintRow(
  offer: LoyaltyStoreOffer,
  catalog: BlueprintCatalog,
  inputs: LoyaltyOfferComputeInputs,
  itemsCost: number | null,
  requiredItems: RequiredItemLine[]
): LoyaltyOfferRow {
  const entry = catalog.byBlueprintTypeID.get(offer.type_id);
  if (!entry) throw new Error(`offer ${offer.offer_id}: not a known blueprint`);

  const build = buildVsBuy({
    blueprint: toIndustryBlueprint(entry.blueprint),
    runs: offer.quantity,
    me: 0,
    te: 0,
    facility: FACILITY_PRESETS.npcStation,
    rigFit: ['none', 'none', 'none'],
    security: 'highsec',
    systemCostIndex: inputs.systemCostIndex ?? 0,
    regionalTaxPct: inputs.regionalTaxPct,
    adjustedPrices: inputs.adjustedPrices ?? {},
    hubPrices: inputs.hubPrices,
    materialSourcing: inputs.useOwn ? inputs.materialSourcing : undefined,
    modifiers: characterModifiers({ skills: inputs.skills, implantTypeIds: [] }),
    standing: inputs.standing,
  });

  const product = entry.blueprint.products[0];
  const revenueCheck = product ? checkedRevenuePrice(inputs, product.typeID) : null;
  const materialsUnpriceable = build.unpricedMaterials.length > 0;
  const revenue =
    materialsUnpriceable || !product || revenueCheck === null
      ? null
      : product.quantity * offer.quantity * revenueCheck.price;

  const profit = loyaltyOfferProfit({
    iskCost: offer.isk_cost,
    lpCost: offer.lp_cost,
    requiredItemsCost: itemsCost,
    revenue,
    buildCost: build.materialCost + build.jobFee.total,
    playerLp: inputs.playerLp,
    liquidationBasis: inputs.liquidationBasis,
    skills: inputs.skills,
    standing: inputs.standing,
  });

  return {
    offer,
    itemName: entry.blueprint.name,
    isBlueprint: true,
    productTypeId: entry.productTypeID,
    productName: entry.productName,
    build,
    profit,
    sellsPerDay: sellsPerDayOf(inputs.sellsPerDayByType, entry.productTypeID),
    requiredItems,
    requiredItemsCost: itemsCost,
    revenueCheck: revenue === null ? null : revenueCheck,
    currency: null,
  };
}

function computeItemRow(
  offer: LoyaltyStoreOffer,
  catalog: BlueprintCatalog,
  inputs: LoyaltyOfferComputeInputs,
  itemsCost: number | null,
  requiredItems: RequiredItemLine[]
): LoyaltyOfferRow {
  const revenueCheck = checkedRevenuePrice(inputs, offer.type_id);
  const revenue = revenueCheck === null ? null : revenueCheck.price * offer.quantity;
  const profit = loyaltyOfferProfit({
    iskCost: offer.isk_cost,
    lpCost: offer.lp_cost,
    requiredItemsCost: itemsCost,
    revenue,
    buildCost: 0,
    playerLp: inputs.playerLp,
    liquidationBasis: inputs.liquidationBasis,
    skills: inputs.skills,
    standing: inputs.standing,
  });
  return {
    offer,
    itemName: inputs.itemNames?.get(offer.type_id) ?? nameForType(catalog, offer.type_id),
    isBlueprint: false,
    productTypeId: null,
    productName: null,
    build: null,
    profit,
    sellsPerDay: sellsPerDayOf(inputs.sellsPerDayByType, offer.type_id),
    requiredItems,
    requiredItemsCost: itemsCost,
    revenueCheck,
    currency: null,
  };
}

export function collectNameableTypeIds(offers: readonly LoyaltyStoreOffer[]): number[] {
  const ids = new Set<number>();
  for (const offer of offers) {
    ids.add(offer.type_id);
    for (const req of offer.required_items) ids.add(req.type_id);
  }
  return [...ids];
}

export function offerPriceTypeIds(
  offers: readonly LoyaltyStoreOffer[],
  catalog: BlueprintCatalog
): number[] {
  const ids = new Set<number>();
  for (const offer of offers) {
    ids.add(offer.type_id);
    for (const req of offer.required_items) ids.add(req.type_id);
    const entry = catalog.byBlueprintTypeID.get(offer.type_id);
    if (entry) {
      if (entry.productTypeID !== null) ids.add(entry.productTypeID);
      for (const m of entry.blueprint.materials) ids.add(m.typeID);
    }
  }
  return [...ids];
}

export function computeLoyaltyOfferRows(inputs: LoyaltyOfferComputeInputs): LoyaltyOfferRow[] {
  const offers = inputs.offers.map((offer) => ({
    offer,
    requiredItems: resolveRequiredItems(
      offer,
      inputs.hubPrices,
      inputs.catalog,
      inputs.itemNames,
      inputs.ownedItems
    ),
  }));
  const currencies = storeCurrencies(
    offers.map(({ offer, requiredItems }) => ({ lpCost: offer.lp_cost, requiredItems }))
  );
  const rows = offers.map(({ offer, requiredItems: resolved }) => {
    const requiredItems = inputs.useOwn
      ? resolved.map((item) =>
          currencies.has(item.typeId) ? item : { ...item, held: item.owned ?? 0 }
        )
      : resolved;
    const itemsCost = sumRequiredItemsCost(requiredItems);
    return inputs.catalog.byBlueprintTypeID.has(offer.type_id)
      ? computeBlueprintRow(offer, inputs.catalog, inputs, itemsCost, requiredItems)
      : computeItemRow(offer, inputs.catalog, inputs, itemsCost, requiredItems);
  });
  return rankByIskPerLp(withCurrencyWorth(rows, currencies, inputs), (r) => r.profit.iskPerLp);
}

export function buildCostOf(row: LoyaltyOfferRow): number {
  return row.build ? row.build.materialCost + row.build.jobFee.total : 0;
}

function netSaleEach(
  inputs: LoyaltyOfferComputeInputs,
  typeId: number,
  units: number
): number | null {
  const check = checkedRevenuePrice(inputs, typeId);
  if (check === null) return null;
  const { netRevenue } = loyaltyOfferProfit({
    iskCost: 0,
    lpCost: 0,
    requiredItemsCost: 0,
    revenue: check.price * units,
    buildCost: 0,
    playerLp: null,
    liquidationBasis: inputs.liquidationBasis,
    skills: inputs.skills,
    standing: inputs.standing,
  });
  return netRevenue === null ? null : netRevenue / units;
}

function withCurrencyWorth(
  rows: LoyaltyOfferRow[],
  currencies: ReadonlySet<number>,
  inputs: LoyaltyOfferComputeInputs
): LoyaltyOfferRow[] {
  if (currencies.size === 0) return rows;
  return rows.map((row) => {
    const currency = currencyWorth(
      {
        lpCost: row.offer.lp_cost,
        requiredItems: row.requiredItems,
        netRevenue: row.profit.netRevenue,
        iskCost: row.offer.isk_cost,
        buildCost: buildCostOf(row),
      },
      currencies
    );
    return {
      ...row,
      currency: currency && {
        ...currency,
        sellEach: netSaleEach(inputs, currency.item.typeId, currency.item.quantity),
      },
    };
  });
}

export function rankRates(rows: readonly LoyaltyOfferRow[]): Map<number, number | null> {
  return new Map(
    rows.map((row) => [
      row.offer.offer_id,
      row.offer.lp_cost > 0 ? row.profit.iskPerLp : (row.currency?.worth ?? null),
    ])
  );
}
