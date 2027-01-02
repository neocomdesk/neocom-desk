import { appUrlOf, type DiscordApp } from './discordApps.js';
import { cleanName, stamp } from './discordFormat.js';
import {
  choicesReply,
  deferReply,
  ephemeralReply,
  type Interaction,
  type InteractionHandler,
} from './discordInteractions.js';
import { ESI_USER_AGENT } from './esiClient.js';
import { esiNames } from './esiNames.js';
import { chunk } from './chunk.js';
import { isPlainRecord } from './guards.js';
import { isNpcStationId } from './locationIds.js';
import { SNAPSHOT_HUBS, addDays, type TypeOpenPrices } from './marketOpenPrices.js';
import { finishedWithin } from './officerNotify.js';
import type { PublicContractOfferRow } from './publicContracts.js';
import type { R2Get } from './r2Client.js';
import { R2_INDEX_KEY, type ContractOfferR2Index } from './contractOfferObjects.js';
import { readOpenPricesFromR2 } from './r2DailySnapshots.js';
import { HOUR_MS, MINUTE_MS } from './timeConstants.js';

const PRICE_COMMAND = 'price';
const CONTRACTS_COMMAND = 'contracts';

const PUBLIC_DATA_ORIGIN = 'https://data.neocomdesk.com';
const READ_TIMEOUT_MS = 10_000;
const ITEM_LIST_PATH = '/data/market/types.json';
const ITEM_LIST_TTL_MS = 6 * HOUR_MS;
const AUTOCOMPLETE_WAIT_MS = 1500;
const CHOICE_MAX = 25;
export const CHOICE_NAME_MAX = 100;
const INDEX_TTL_MS = MINUTE_MS;
const NAMES_PER_CALL = 1000;

export const itemOption = {
  type: 3,
  name: 'item',
  description: 'Item name',
  required: true,
  autocomplete: true,
  max_length: CHOICE_NAME_MAX,
} as const;

export const hubName = (id: string): string => id[0]!.toUpperCase() + id.slice(1);

export const hubOption = {
  type: 3,
  name: 'hub',
  description: 'Trade hub, Jita if left out',
  choices: SNAPSHOT_HUBS.map((hub) => ({ name: hubName(hub.id), value: hub.id })),
} as const;

export const hubOf = (id: string) => SNAPSHOT_HUBS.find((h) => h.id === id) ?? SNAPSHOT_HUBS[0];

export const MARKET_COMMANDS = [
  {
    name: PRICE_COMMAND,
    description: 'Trade hub price of an item',
    type: 1,
    dm_permission: false,
    options: [itemOption, hubOption],
  },
  {
    name: CONTRACTS_COMMAND,
    description: 'Cheapest public contract for an item',
    type: 1,
    dm_permission: false,
    options: [itemOption],
  },
] as const;

interface Item {
  typeId: number;
  name: string;
  key: string;
}

const itemOf = (typeId: number, name: string): Item => ({ typeId, name, key: name.toLowerCase() });

function held<T>(
  load: () => Promise<T>,
  ttlMs: number,
  now: () => number,
  { serveStale = false } = {}
): () => Promise<T> {
  let good: { value: T; at: number } | null = null;
  let pending: Promise<T> | null = null;
  return () => {
    if (good && now() - good.at <= ttlMs) return Promise.resolve(good.value);
    pending ??= load()
      .then((value) => {
        good = { value, at: now() };
        return value;
      })
      .finally(() => {
        pending = null;
      });
    if (!good || !serveStale) return pending;
    pending.catch(() => undefined);
    return Promise.resolve(good.value);
  };
}

export function createPublicMarket(fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  async function getJson(url: string): Promise<unknown> {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': ESI_USER_AGENT },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Public GET ${url}: HTTP ${response.status}`);
    return response.json();
  }

  const get: R2Get = (key) => getJson(`${PUBLIC_DATA_ORIGIN}/${key}`);

  const offerIndex = held(
    async () => {
      const index = (await get(R2_INDEX_KEY)) as ContractOfferR2Index | null;
      if (!index || !isPlainRecord(index.types)) {
        throw new Error('Contract offer index is missing');
      }
      return index;
    },
    INDEX_TTL_MS,
    now
  );

  let appUrl = '';
  const marketItems = held(
    async () => {
      const rows = (await getJson(`${appUrl}${ITEM_LIST_PATH}`)) as
        { typeId: number; name: string }[] | null;
      if (!rows) throw new Error('Item list is missing');
      return rows.map(({ typeId, name }) => itemOf(typeId, name));
    },
    ITEM_LIST_TTL_MS,
    now,
    { serveStale: true }
  );

  const contractItems = held(
    async () => {
      const [market, index] = await Promise.all([marketItems(), offerIndex()]);
      const known = new Set(market.map((item) => item.typeId));
      const others = Object.keys(index.types)
        .map(Number)
        .filter((typeId) => !known.has(typeId));
      const names = await Promise.all(
        chunk(others, NAMES_PER_CALL).map((ids) => esiNames(ids, fetchImpl))
      );
      return [
        ...market,
        ...names.flatMap((page) => [...page].map(([typeId, name]) => itemOf(typeId, name))),
      ];
    },
    ITEM_LIST_TTL_MS,
    now,
    { serveStale: true }
  );

  return {
    now,
    items(app: DiscordApp): Promise<Item[]> {
      appUrl = appUrlOf(app);
      return marketItems();
    },
    contractItems(app: DiscordApp): Promise<Item[]> {
      appUrl = appUrlOf(app);
      return contractItems();
    },
    async openPrices(typeId: number): Promise<TypeOpenPrices | null> {
      return (await readOpenPricesFromR2(get, typeId)) as TypeOpenPrices | null;
    },
    async offers(typeId: number): Promise<{ rows: PublicContractOfferRow[]; syncedAt: number }> {
      const index = await offerIndex();
      const names = index.types[String(typeId)]?.objects ?? [];
      const objects = await Promise.all(names.map((name) => get(name)));
      if (objects.some((rows) => !Array.isArray(rows))) {
        throw new Error('Contract offer object is missing');
      }
      const rows = (objects as PublicContractOfferRow[][])
        .flat()
        .filter((row) => row.typeId === typeId && row.dateExpired > now());
      return { rows, syncedAt: index.lastSyncedAt };
    },
    async name(id: number): Promise<string | undefined> {
      return (await esiNames([id], fetchImpl, 5_000)).get(id);
    },
  };
}

export type PublicMarket = ReturnType<typeof createPublicMarket>;

type ItemList = (app: DiscordApp) => Promise<Item[]>;

export function optionOf(interaction: Interaction, name: string) {
  const options = interaction.data?.options;
  return (options?.[0]?.options ?? options)?.find((o) => o.name === name)?.value;
}

export function optionValue(interaction: Interaction, name: string): string {
  const value = optionOf(interaction, name);
  return typeof value === 'string' ? value : '';
}

function matches(items: readonly Item[], typed: string): Item[] {
  const query = typed.trim().toLowerCase();
  if (!query) return [];
  const rank = (item: Item) => (item.key === query ? 0 : item.key.startsWith(query) ? 1 : 2);
  return items
    .filter((item) => item.key.includes(query) && item.name.length <= CHOICE_NAME_MAX)
    .sort((a, b) => rank(a) - rank(b) || a.name.length - b.name.length)
    .slice(0, CHOICE_MAX);
}

export function itemAutocomplete(items: ItemList): InteractionHandler {
  return async (interaction, app) => {
    let loaded: Item[] = [];
    await finishedWithin(
      items(app).then((list) => {
        loaded = list;
      }),
      AUTOCOMPLETE_WAIT_MS
    ).catch(() => false);
    return choicesReply(
      matches(loaded, optionValue(interaction, 'item')).map(({ name }) => ({ name, value: name }))
    );
  };
}

export function itemCommand(
  items: ItemList,
  answer: (item: Item, interaction: Interaction) => Promise<string>
): InteractionHandler {
  return async (interaction, app) =>
    deferReply(async () => {
      const typed = optionValue(interaction, 'item').trim();
      const key = typed.toLowerCase();
      const item = (await items(app)).find((candidate) => candidate.key === key);
      return ephemeralReply(
        item
          ? await answer(item, interaction)
          : `No item named "${cleanName(typed)}". Pick one from the list as you type.`
      );
    });
}

export const isk = (value: number): string => `${value.toLocaleString('en-US')} ISK`;

export function signedPercent(value: number, before: number): string {
  const change = ((value - before) / before) * 100;
  return `${change > 0 ? '+' : ''}${change.toFixed(1)}%`;
}

const TREND_DAYS = [7, 30];

function priceLine(
  label: string,
  dates: readonly string[],
  series: readonly (number | null)[]
): string {
  const latest = series.at(-1);
  if (latest == null) return `${label}: no orders`;
  const changes = TREND_DAYS.flatMap((days) => {
    const before = series[dates.indexOf(addDays(dates.at(-1)!, -days))];
    if (before == null) return [];
    return [`${days}d ${signedPercent(latest, before)}`];
  });
  return `${label} ${isk(latest)}${changes.length ? ` (${changes.join(', ')})` : ''}`;
}

function priceCommand(market: PublicMarket): InteractionHandler {
  return itemCommand(market.items, async (item, interaction) => {
    const hub = hubOf(optionValue(interaction, 'hub'));
    const stored = await market.openPrices(item.typeId);
    const series = stored?.stations[String(hub.stationId)];
    const title = `**${item.name}** · ${hubName(hub.id)}`;
    if (!stored || !series || (series.sell.at(-1) == null && series.buy.at(-1) == null)) {
      return `${title}\nNo price: no orders there in the latest daily snapshot.`;
    }
    return [
      title,
      priceLine('Sell', stored.dates, series.sell),
      priceLine('Buy', stored.dates, series.buy),
      `Daily snapshot of ${stored.dates.at(-1)}`,
    ].join('\n');
  });
}

interface Offer {
  row: PublicContractOfferRow;
  quantity: number;
  ask: number;
  copy: string;
}

function plainOffer(lines: readonly PublicContractOfferRow[]): Offer | null {
  const row = lines[0]!;
  if (row.requestsItems || row.requestedPlex || (row.lineCount ?? 1) > lines.length) return null;
  const ask = row.isAuction ? row.buyout : row.price;
  if (ask == null || ask <= 0) return null;
  const copies = lines.filter((line) => line.isBlueprintCopy).length;
  const runs = lines.length === 1 && row.runs ? `, ${row.runs} runs` : '';
  const copy = copies === 0 ? '' : lines.length === 1 ? ` (copy${runs})` : ' (includes copies)';
  return { row, ask, copy, quantity: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

async function placeOf(market: PublicMarket, row: PublicContractOfferRow): Promise<string> {
  if (isNpcStationId(row.locationId)) {
    return (await market.name(row.locationId)) ?? 'an NPC station';
  }
  const region = await market.name(row.regionId);
  return region ? `a player structure in ${region}` : 'a player structure';
}

function contractsCommand(market: PublicMarket): InteractionHandler {
  return itemCommand(market.contractItems, async (item) => {
    const { rows, syncedAt } = await market.offers(item.typeId);
    const title = `**${item.name}** · public contracts`;
    if (rows.length === 0) return `${title}\nNo public contracts for it right now.`;
    const contracts = new Map<number, PublicContractOfferRow[]>();
    for (const row of rows) {
      contracts.set(row.contractId, [...(contracts.get(row.contractId) ?? []), row]);
    }
    const best = [...contracts.values()]
      .flatMap((lines) => plainOffer(lines) ?? [])
      .sort((a, b) => a.ask / a.quantity - b.ask / b.quantity)[0];
    const count = contracts.size;
    const units = best && best.quantity > 1 ? ` for ${best.quantity.toLocaleString('en-US')}` : '';
    return [
      title,
      best
        ? `Cheapest: ${isk(best.ask)}${units}${best.copy} · ${await placeOf(market, best.row)}`
        : 'Listed, but none sells it alone for ISK.',
      `${count} ${count === 1 ? 'contract includes' : 'contracts include'} it. Updated ${stamp(syncedAt, 'R')}`,
    ].join('\n');
  });
}

export function marketHandlers(market: PublicMarket): {
  commands: Record<string, InteractionHandler>;
  autocomplete: Record<string, InteractionHandler>;
} {
  return {
    commands: {
      [PRICE_COMMAND]: priceCommand(market),
      [CONTRACTS_COMMAND]: contractsCommand(market),
    },
    autocomplete: {
      [PRICE_COMMAND]: itemAutocomplete(market.items),
      [CONTRACTS_COMMAND]: itemAutocomplete(market.contractItems),
    },
  };
}
