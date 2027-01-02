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
import { isPlainRecord } from './guards.js';
import { SNAPSHOT_HUBS, addDays, type TypeOpenPrices } from './marketOpenPrices.js';
import type { PublicContractOfferRow } from './publicContracts.js';
import type { R2Get } from './r2Client.js';
import { R2_INDEX_KEY, type ContractOfferR2Index } from './contractOfferObjects.js';
import { readOpenPricesFromR2 } from './r2DailySnapshots.js';
import { HOUR_MS } from './timeConstants.js';

const PRICE_COMMAND = 'price';
const CONTRACTS_COMMAND = 'contracts';

const PUBLIC_DATA_ORIGIN = 'https://data.neocomdesk.com';
const READ_TIMEOUT_MS = 10_000;
const ITEM_LIST_PATH = '/data/market/types.json';
const ITEM_LIST_TTL_MS = 6 * HOUR_MS;
const AUTOCOMPLETE_WAIT_MS = 1500;
const CHOICE_MAX = 25;
const CHOICE_NAME_MAX = 100;
const NPC_STATION_IDS = { from: 60_000_000, to: 64_000_000 };

const itemOption = {
  type: 3,
  name: 'item',
  description: 'Item name',
  required: true,
  autocomplete: true,
  max_length: CHOICE_NAME_MAX,
} as const;

const hubName = (id: string): string => id[0]!.toUpperCase() + id.slice(1);

export const MARKET_COMMANDS = [
  {
    name: PRICE_COMMAND,
    description: 'Trade hub price of an item',
    type: 1,
    dm_permission: false,
    options: [
      itemOption,
      {
        type: 3,
        name: 'hub',
        description: 'Trade hub, Jita if left out',
        choices: SNAPSHOT_HUBS.map((hub) => ({ name: hubName(hub.id), value: hub.id })),
      },
    ],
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

export function createPublicMarket(fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  let list: { items: Promise<Item[]>; at: number } | null = null;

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

  async function loadItems(appUrl: string): Promise<Item[]> {
    const rows = (await getJson(`${appUrl}${ITEM_LIST_PATH}`)) as
      { typeId: number; name: string }[] | null;
    if (!rows) throw new Error('Item list is missing');
    return rows.map(({ typeId, name }) => ({ typeId, name, key: name.toLowerCase() }));
  }

  return {
    fetchImpl,
    now,
    get,
    items(app: DiscordApp): Promise<Item[]> {
      if (!list || now() - list.at > ITEM_LIST_TTL_MS) {
        const pending = { items: loadItems(appUrlOf(app)), at: now() };
        pending.items.catch(() => {
          if (list === pending) list = null;
        });
        list = pending;
      }
      return list.items;
    },
  };
}

export type PublicMarket = ReturnType<typeof createPublicMarket>;

function optionValue(interaction: Interaction, name: string): string {
  const value = interaction.data?.options?.find((o) => o.name === name)?.value;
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

async function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), ms);
  });
  try {
    return await Promise.race([work.catch(() => fallback), late]);
  } finally {
    clearTimeout(timer);
  }
}

function autocomplete(market: PublicMarket): InteractionHandler {
  return async (interaction, app) => {
    const items = await within(market.items(app), AUTOCOMPLETE_WAIT_MS, []);
    return choicesReply(
      matches(items, optionValue(interaction, 'item')).map(({ name }) => ({ name, value: name }))
    );
  };
}

function itemCommand(
  market: PublicMarket,
  answer: (item: Item, interaction: Interaction) => Promise<string>
): InteractionHandler {
  return async (interaction, app) =>
    deferReply(async () => {
      const typed = optionValue(interaction, 'item').trim();
      const key = typed.toLowerCase();
      const item = (await market.items(app)).find((candidate) => candidate.key === key);
      return ephemeralReply(
        item
          ? await answer(item, interaction)
          : `No item named "${cleanName(typed)}". Pick one from the list as you type.`
      );
    });
}

const isk = (value: number): string => `${value.toLocaleString('en-US')} ISK`;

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
    const change = ((latest - before) / before) * 100;
    return [`${days}d ${change > 0 ? '+' : ''}${change.toFixed(1)}%`];
  });
  return `${label} ${isk(latest)}${changes.length ? ` (${changes.join(', ')})` : ''}`;
}

function priceCommand(market: PublicMarket): InteractionHandler {
  return itemCommand(market, async (item, interaction) => {
    const chosen = optionValue(interaction, 'hub');
    const hub = SNAPSHOT_HUBS.find((h) => h.id === chosen) ?? SNAPSHOT_HUBS[0];
    const stored = (await readOpenPricesFromR2(market.get, item.typeId)) as TypeOpenPrices | null;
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

function askOf(row: PublicContractOfferRow): number | null {
  if (row.requestsItems || row.requestedPlex || (row.lineCount ?? 1) > 1) return null;
  const ask = row.isAuction ? row.buyout : row.price;
  return ask != null && ask > 0 ? ask : null;
}

function offerLabel(row: PublicContractOfferRow): string {
  const count = row.quantity > 1 ? ` for ${row.quantity.toLocaleString('en-US')}` : '';
  if (!row.isBlueprintCopy) return count;
  return `${count} (copy${row.runs ? `, ${row.runs} runs` : ''})`;
}

async function placeOf(market: PublicMarket, row: PublicContractOfferRow): Promise<string> {
  const isStation = row.locationId >= NPC_STATION_IDS.from && row.locationId < NPC_STATION_IDS.to;
  const id = isStation ? row.locationId : row.regionId;
  const name = (await esiNames([id], market.fetchImpl, 5_000)).get(id);
  if (isStation) return name ?? 'an NPC station';
  return name ? `a player structure in ${name}` : 'a player structure';
}

async function offerRows(
  market: PublicMarket,
  typeId: number
): Promise<{ rows: PublicContractOfferRow[]; syncedAt: number }> {
  const index = (await market.get(R2_INDEX_KEY)) as ContractOfferR2Index | null;
  if (!isPlainRecord(index?.types)) throw new Error('Contract offer index is missing');
  const names = index.types[String(typeId)]?.objects ?? [];
  const objects = await Promise.all(names.map((name) => market.get(name)));
  if (objects.some((rows) => !Array.isArray(rows))) {
    throw new Error('Contract offer object is missing');
  }
  const rows = (objects as PublicContractOfferRow[][])
    .flat()
    .filter((row) => row.typeId === typeId && row.dateExpired > market.now());
  return { rows, syncedAt: index.lastSyncedAt };
}

function contractsCommand(market: PublicMarket): InteractionHandler {
  return itemCommand(market, async (item) => {
    const { rows, syncedAt } = await offerRows(market, item.typeId);
    const title = `**${item.name}** · public contracts`;
    if (rows.length === 0) return `${title}\nNo public contracts for it right now.`;
    const count = new Set(rows.map((row) => row.contractId)).size;
    const priced = rows
      .flatMap((row) => {
        const ask = askOf(row);
        return ask === null ? [] : [{ row, ask }];
      })
      .sort((a, b) => a.ask / a.row.quantity - b.ask / b.row.quantity);
    const best = priced[0];
    return [
      title,
      best
        ? `Cheapest: ${isk(best.ask)}${offerLabel(best.row)} · ${await placeOf(market, best.row)}`
        : 'Listed, but none sells it alone for ISK.',
      `${count} ${count === 1 ? 'contract includes' : 'contracts include'} it. Updated ${stamp(syncedAt, 'R')}`,
    ].join('\n');
  });
}

export function marketHandlers(market: PublicMarket): {
  commands: Record<string, InteractionHandler>;
  autocomplete: Record<string, InteractionHandler>;
} {
  const names = autocomplete(market);
  return {
    commands: {
      [PRICE_COMMAND]: priceCommand(market),
      [CONTRACTS_COMMAND]: contractsCommand(market),
    },
    autocomplete: { [PRICE_COMMAND]: names, [CONTRACTS_COMMAND]: names },
  };
}
