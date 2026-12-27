export interface CurrencyItem {
  typeId: number;
  quantity: number;
  unitPrice: number | null;
  held?: number;
}

export interface CurrencyOffer<T extends CurrencyItem = CurrencyItem> {
  lpCost: number;
  requiredItems: readonly T[];
}

export interface CurrencyWorthInput<T extends CurrencyItem> extends CurrencyOffer<T> {
  netRevenue: number | null;
  iskCost: number;
  buildCost: number;
}

export interface CurrencyWorth<T extends CurrencyItem = CurrencyItem> {
  item: T;
  worth: number | null;
  sellEach?: number | null;
}

const MIN_CURRENCY_OFFERS = 2;

function chargedCurrency<T extends CurrencyItem>(
  offer: CurrencyOffer<T>,
  lpStore: boolean
): T | null {
  if (offer.lpCost > 0) return null;
  const candidates =
    !lpStore && offer.requiredItems.length === 1
      ? offer.requiredItems
      : offer.requiredItems.filter((item) => item.unitPrice === null);
  return candidates.length === 1 && candidates[0].quantity > 0 ? candidates[0] : null;
}

export function storeCurrencies(offers: readonly CurrencyOffer[]): ReadonlySet<number> {
  const uses = new Map<number, number>();
  const lpStore = offers.some((offer) => offer.lpCost > 0);
  for (const offer of offers) {
    const item = chargedCurrency(offer, lpStore);
    if (item) uses.set(item.typeId, (uses.get(item.typeId) ?? 0) + 1);
  }
  return new Set([...uses].filter(([, n]) => n >= MIN_CURRENCY_OFFERS).map(([typeId]) => typeId));
}

export function currencyWorth<T extends CurrencyItem>(
  input: CurrencyWorthInput<T>,
  currencies: ReadonlySet<number>
): CurrencyWorth<T> | null {
  if (input.lpCost > 0) return null;
  const charged = input.requiredItems.filter((item) => currencies.has(item.typeId));
  const [currency] = charged;
  const others = input.requiredItems.filter((item) => item !== currency);
  if (charged.length !== 1 || currency.quantity <= 0) return null;
  if (others.some((item) => item.unitPrice === null && item.quantity > (item.held ?? 0)))
    return null;
  if (input.netRevenue === null) return { item: currency, worth: null };
  const priced = others.reduce(
    (sum, item) => sum + (item.unitPrice ?? 0) * Math.max(0, item.quantity - (item.held ?? 0)),
    0
  );
  const left = input.netRevenue - input.iskCost - input.buildCost - priced;
  return { item: currency, worth: left / currency.quantity };
}
