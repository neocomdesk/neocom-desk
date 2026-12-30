import { rankSources, type LpOfferInput } from '@/engine/fittings/implantSources';
import {
  cheapestSkinContract,
  cheapestSkinSale,
  rankSkinOffers,
  type SkinLicence,
  type SkinOffer,
} from '@/engine/fittings/skinOffers';
import {
  loadOfferIndex,
  loadOffersForTypes,
} from '@/features/contractSearch/publicContractOfferIndex';
import { loadLpRates } from '@/features/loyalty/lpRates';
import { loadLpStoreSnapshot, toStoreOffer } from '@/features/loyalty/lpStoreSnapshot';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { getHubPricesWithStatus } from '@/market/prices';
import { loadLpCorporations } from '@/sde/loadMarketSde';
import { loadSkinLicences } from '@/sde/loadSde';

export interface SkinOffersRead {
  offers: SkinOffer[];
  incomplete: boolean;
}

const UNREAD: SkinOffersRead = { offers: [], incomplete: true };

interface LpDeal extends LpOfferInput {
  typeId: number;
  days: number | undefined;
  offerId: number;
}

async function saleAt(licences: readonly SkinLicence[], hub: TradeHub): Promise<SkinOffersRead> {
  const { prices, unreachable } = await getHubPricesWithStatus(
    hub,
    licences.map(([typeId]) => typeId)
  );
  const sale = cheapestSkinSale(licences, (typeId) => prices.get(typeId)?.sellMin ?? null);
  return {
    offers: sale ? [{ kind: 'market', hubId: hub.id, ...sale }] : [],
    incomplete: unreachable,
  };
}

async function marketOffers(
  licences: readonly SkinLicence[],
  hub: TradeHub
): Promise<SkinOffersRead> {
  const here = await saleAt(licences, hub);
  if (here.offers.length > 0) return here;
  const elsewhere = await Promise.all(
    TRADE_HUBS.filter(({ id }) => id !== hub.id).map((other) => saleAt(licences, other))
  );
  return {
    offers: rankSkinOffers(elsewhere.flatMap(({ offers }) => offers)).slice(0, 1),
    incomplete: [here, ...elsewhere].some(({ incomplete }) => incomplete),
  };
}

async function contractOffers(licences: readonly SkinLicence[]): Promise<SkinOffersRead> {
  const index = await loadOfferIndex();
  const rows =
    index && (await loadOffersForTypes(index, new Set(licences.map(([typeId]) => typeId))));
  if (!rows) return UNREAD;
  const sale = cheapestSkinContract(licences, rows, Date.now());
  return { offers: sale ? [{ kind: 'contract', ...sale }] : [], incomplete: false };
}

async function lpDeals(licences: readonly SkinLicence[]): Promise<LpDeal[]> {
  const { cached } = await loadLpStoreSnapshot();
  if (cached === null) throw new Error('LP store snapshot unavailable');
  const days = new Map<number, number | undefined>(
    licences.map(([typeId, limit]) => [typeId, limit])
  );
  const deals = cached.data.rows.flatMap(({ corporationId, offers }) =>
    offers
      .filter(([, typeId]) => days.has(typeId))
      .map((offer) => ({ corporationId, offer: toStoreOffer(offer) }))
  );
  if (deals.length === 0) return [];
  const names = new Map((await loadLpCorporations()).map(({ id, name }) => [id, name]));
  return deals.map(({ corporationId, offer }) => ({
    typeId: offer.type_id,
    days: days.get(offer.type_id),
    corporationId,
    corpName: names.get(corporationId) ?? String(corporationId),
    offerId: offer.offer_id,
    iskCost: offer.isk_cost,
    lpCost: offer.lp_cost,
    quantity: offer.quantity,
    requiredItems: offer.required_items.map(({ type_id, quantity }) => ({
      typeId: type_id,
      quantity,
    })),
  }));
}

async function lpCosts(deals: readonly LpDeal[], hub: TradeHub): Promise<(number | null)[]> {
  const turnIns = new Set(
    deals.flatMap(({ requiredItems }) => requiredItems.map(({ typeId }) => typeId))
  );
  const [rateOf, { prices }] = await Promise.all([
    loadLpRates(
      deals.map(({ corporationId }) => corporationId),
      hub
    ),
    getHubPricesWithStatus(hub, [...turnIns]),
  ]);
  return deals.map((deal) => {
    const [source] = rankSources(deal.typeId, [deal], {
      selectedHubId: hub.id,
      hubPrices: () => [],
      turnInPrice: (typeId) => prices.get(typeId)?.sellMin ?? null,
      lpRate: (corporationId) => rateOf(corporationId).rate,
      lpBalance: () => null,
      owned: () => 0,
    });
    return source.kind === 'lp' && source.blocked ? null : source.cost;
  });
}

const lpOffer = (deal: LpDeal, cost: number | null): SkinOffer => ({
  kind: 'lp',
  typeId: deal.typeId,
  ...(deal.days !== undefined && { days: deal.days }),
  isk: deal.iskCost,
  corporationId: deal.corporationId,
  corpName: deal.corpName,
  offerId: deal.offerId,
  lp: deal.lpCost,
  turnIns: deal.requiredItems.length > 0,
  cost,
});

export async function loadSkinOffers(
  hullTypeId: number,
  materialSetId: number,
  hub: TradeHub
): Promise<SkinOffersRead> {
  const licences = (await loadSkinLicences())[hullTypeId]?.[materialSetId];
  if (!licences) return { offers: [], incomplete: false };
  const [market, contract, lp] = await Promise.all([
    marketOffers(licences, hub).catch(() => UNREAD),
    contractOffers(licences).catch(() => UNREAD),
    lpDeals(licences).catch(() => null),
  ]);
  const forIsk = [...market.offers, ...contract.offers];
  const deals = lp ?? [];
  const comparable = deals.length > 0 && forIsk.length + deals.length > 1;
  const costs = comparable ? await lpCosts(deals, hub).catch(() => []) : [];
  return {
    offers: rankSkinOffers([
      ...forIsk,
      ...deals.map((deal, index) => lpOffer(deal, costs[index] ?? null)),
    ]),
    incomplete: market.incomplete || contract.incomplete || lp === null,
  };
}
