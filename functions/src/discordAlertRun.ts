import {
  allServerAlerts,
  changeServerAlerts,
  type DailyAlert,
  type PriceAlert,
  type ServerAlerts,
} from './discordAlertStore.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import { chunk } from './chunk.js';
import { createPublicMarket, hubName, hubOf, isk, signedPercent } from './discordMarketCommands.js';
import { addDays, type TypeOpenPrices } from './marketOpenPrices.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { sendMessage, type SendOutcome } from './discordRest.js';
import { priceAlertCrossed } from './serverEvents.js';
import { fetchFuzzworkPrices } from './serverEventSources.js';
import { utcDay } from './timeConstants.js';

export const REPORT_UTC_HOUR = 12;
const REPORT_WINDOW_DAYS = 90;
const REPORT_LINES_PER_MESSAGE = 10;

export function reportFigures(
  dates: readonly string[],
  sell: readonly (number | null)[]
): string | null {
  const price = sell.at(-1);
  if (price == null) return null;
  const last = dates.at(-1)!;
  const from = addDays(last, 1 - REPORT_WINDOW_DAYS);
  const window = sell.filter((value, i): value is number => value != null && dates[i]! >= from);
  const low = Math.min(...window);
  const high = Math.max(...window);
  const before = sell[dates.indexOf(addDays(last, -1))];
  return [
    isk(price),
    ...(before == null ? [] : [`day ${signedPercent(price, before)}`]),
    high === low
      ? `flat over ${REPORT_WINDOW_DAYS} days`
      : `${Math.round(((price - low) / (high - low)) * 100)}% of ${REPORT_WINDOW_DAYS} day range`,
  ].join(', ');
}

type Prices = Map<string, Map<number, number | null>>;

async function hubPrices(deps: DiscordFeedDeps, servers: readonly ServerAlerts[]): Promise<Prices> {
  const wanted = new Map<string, Set<number>>();
  for (const alert of servers.flatMap((server) => server.alerts)) {
    if (alert.kind !== 'price') continue;
    wanted.set(alert.hub, (wanted.get(alert.hub) ?? new Set()).add(alert.typeId));
  }
  const prices: Prices = new Map();
  for (const [hub, typeIds] of wanted) {
    const read = await fetchFuzzworkPrices(hubOf(hub).stationId, [...typeIds], deps.fetchImpl);
    if (read) prices.set(hub, read);
    else deps.log('Discord alert price read failed', { hub });
  }
  return prices;
}

interface Edge {
  alert: PriceAlert;
  price: number;
  met: boolean;
}

const setMet = (deps: DiscordFeedDeps, server: ServerAlerts, met: ReadonlyMap<string, boolean>) =>
  changeServerAlerts(deps.db, server, (current) => {
    const found = new Set<string>();
    const alerts = current.alerts.map((alert) => {
      const value = met.get(alert.id);
      if (alert.kind !== 'price' || value === undefined || alert.met === value) return alert;
      found.add(alert.id);
      return { ...alert, met: value };
    });
    return { result: found, next: found.size > 0 ? { ...current, alerts } : undefined };
  });

async function priceAlerts(
  deps: DiscordFeedDeps,
  app: DiscordApp,
  server: ServerAlerts,
  prices: Prices
): Promise<number> {
  const edges = server.alerts.flatMap((alert): Edge[] => {
    if (alert.kind !== 'price') return [];
    const price = prices.get(alert.hub)?.get(alert.typeId);
    if (price == null) return [];
    const met = priceAlertCrossed({ ...alert, price });
    return met === alert.met ? [] : [{ alert, price, met }];
  });
  if (edges.length === 0) return 0;
  const claimed = await setMet(deps, server, new Map(edges.map((e) => [e.alert.id, e.met])));
  let posted = 0;
  for (const { alert, price } of edges.filter((e) => e.met && claimed.has(e.alert.id))) {
    const outcome = await sendMessage(
      deps,
      app,
      alert.channelId,
      `**${alert.name}** is ${isk(price)} at ${hubName(alert.hub)}, ` +
        `at or ${alert.direction} ${isk(alert.targetPrice)}.`
    );
    if (outcome === 'sent') posted++;
    if (outcome === 'failed') await setMet(deps, server, new Map([[alert.id, false]]));
  }
  return posted;
}

type ReadSeries = (typeId: number) => Promise<TypeOpenPrices | null>;

async function reportLine(read: ReadSeries, alert: DailyAlert): Promise<string> {
  const stored = await read(alert.typeId);
  const series = stored?.stations[String(hubOf(alert.hub).stationId)];
  const figures = series && reportFigures(stored.dates, series.sell);
  return `**${alert.name}** (${hubName(alert.hub)}): ${
    figures ?? 'no price in the latest daily snapshot'
  }`;
}

const setReported = (
  deps: DiscordFeedDeps,
  server: ServerAlerts,
  channelId: string,
  day: string | null
) =>
  changeServerAlerts(deps.db, server, (current) => {
    const reported = { ...current.reported };
    const watched = current.alerts.some((a) => a.kind === 'daily' && a.channelId === channelId);
    if (!watched || (day !== null && reported[channelId] === day)) return { result: false };
    if (day === null) delete reported[channelId];
    else reported[channelId] = day;
    return { result: true, next: { ...current, reported } };
  });

async function dailyReports(
  deps: DiscordFeedDeps,
  app: DiscordApp,
  server: ServerAlerts,
  read: ReadSeries
): Promise<number> {
  const now = deps.now();
  if (new Date(now).getUTCHours() < REPORT_UTC_HOUR) return 0;
  const today = utcDay(now);
  const channels = new Map<string, DailyAlert[]>();
  for (const alert of server.alerts) {
    if (alert.kind !== 'daily' || server.reported[alert.channelId] === today) continue;
    channels.set(alert.channelId, [...(channels.get(alert.channelId) ?? []), alert]);
  }
  let posted = 0;
  for (const [channelId, watched] of channels) {
    const lines = await Promise.all(watched.map((alert) => reportLine(read, alert)));
    if (!(await setReported(deps, server, channelId, today))) continue;
    const messages = chunk(lines, REPORT_LINES_PER_MESSAGE);
    let first: SendOutcome | undefined;
    for (const [i, part] of messages.entries()) {
      const heading = i === 0 ? [`**Daily market report** · ${today}`] : [];
      const outcome = await sendMessage(deps, app, channelId, [...heading, ...part].join('\n'));
      first ??= outcome;
      if (outcome !== 'sent') break;
    }
    if (first === 'sent') posted++;
    if (first === 'failed') await setReported(deps, server, channelId, null);
  }
  return posted;
}

export async function runMarketAlerts(
  deps: DiscordFeedDeps
): Promise<{ servers: number; alerts: number; reports: number }> {
  const servers = await allServerAlerts(deps.db);
  const prices = await hubPrices(deps, servers);
  const market = createPublicMarket(deps.fetchImpl, deps.now);
  const series = new Map<number, Promise<TypeOpenPrices | null>>();
  const read: ReadSeries = (typeId) => {
    const held = series.get(typeId) ?? market.openPrices(typeId);
    series.set(typeId, held);
    return held;
  };
  let alerts = 0;
  let reports = 0;
  for (const server of servers) {
    const app = findDiscordApp(deps.apps, server.applicationId);
    if (!app) continue;
    try {
      alerts += await priceAlerts(deps, app, server, prices);
      reports += await dailyReports(deps, app, server, read);
    } catch (error) {
      deps.log('Discord market alerts failed for a server', {
        guildId: server.guildId,
        error: String(error),
      });
    }
  }
  return { servers: servers.length, alerts, reports };
}
