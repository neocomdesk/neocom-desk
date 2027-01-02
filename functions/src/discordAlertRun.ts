import {
  allServerAlerts,
  changeServerAlerts,
  type DailyAlert,
  type ServerAlerts,
} from './discordAlertStore.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import { chunk } from './chunk.js';
import { createPublicMarket, hubName, hubOf, isk, signedPercent } from './discordMarketCommands.js';
import { addDays, type TypeOpenPrices } from './marketOpenPrices.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { sendMessage } from './discordRest.js';
import { priceAlertCrossed } from './serverEvents.js';
import { fetchFuzzworkPrices } from './serverEventSources.js';
import { MINUTE_MS, utcDay } from './timeConstants.js';

export const REPORT_UTC_HOUR = 12;
export const RUN_BUDGET_MS = 2 * MINUTE_MS;
const ROTATION_MS = 15 * MINUTE_MS;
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

const setMet = (deps: DiscordFeedDeps, server: ServerAlerts, id: string, met: boolean) =>
  changeServerAlerts(deps.db, server, (current) => {
    const found = current.alerts.some((a) => a.id === id && a.kind === 'price' && a.met !== met);
    const alerts = current.alerts.map((a) => (a.id === id ? { ...a, met } : a));
    return { result: found, next: found ? { ...current, alerts } : undefined };
  });

async function priceAlerts(
  deps: DiscordFeedDeps,
  app: DiscordApp,
  server: ServerAlerts,
  prices: Prices
): Promise<number> {
  let posted = 0;
  for (const alert of server.alerts) {
    if (alert.kind !== 'price') continue;
    const price = prices.get(alert.hub)?.get(alert.typeId);
    if (price == null) continue;
    const met = priceAlertCrossed({ ...alert, price });
    if (met === alert.met || !(await setMet(deps, server, alert.id, met)) || !met) continue;
    const outcome = await sendMessage(
      deps,
      app,
      alert.channelId,
      `**${alert.name}** is ${isk(price)} at ${hubName(alert.hub)}, ` +
        `at or ${alert.direction} ${isk(alert.targetPrice)}.`
    );
    if (outcome === 'sent') posted++;
    if (outcome === 'failed') await setMet(deps, server, alert.id, false);
  }
  return posted;
}

type ReadSeries = (typeId: number) => Promise<TypeOpenPrices | null>;

interface ReportLine {
  text: string;
  date?: string;
  unread?: boolean;
}

async function reportLine(read: ReadSeries, alert: DailyAlert): Promise<ReportLine> {
  const title = `**${alert.name}** (${hubName(alert.hub)}): `;
  const missing = `${title}no price in the latest daily snapshot`;
  try {
    const stored = await read(alert.typeId);
    const series = stored?.stations[String(hubOf(alert.hub).stationId)];
    const figures = series && reportFigures(stored.dates, series.sell);
    return figures ? { text: `${title}${figures}`, date: stored.dates.at(-1) } : { text: missing };
  } catch {
    return { text: missing, unread: true };
  }
}

function reportMessages(lines: readonly ReportLine[]): string[] {
  const newest = lines
    .flatMap((line) => line.date ?? [])
    .sort()
    .at(-1);
  const texts = lines.map(({ text, date }) =>
    date && date !== newest ? `${text} (snapshot of ${date})` : text
  );
  return chunk(texts, REPORT_LINES_PER_MESSAGE).map((part, i) =>
    [
      ...(i === 0 ? [`**Daily market report**${newest ? ` · snapshot of ${newest}` : ''}`] : []),
      ...part,
    ].join('\n')
  );
}

const watchesReport = (server: ServerAlerts, channelId: string): boolean =>
  server.alerts.some((a) => a.kind === 'daily' && a.channelId === channelId);

const claimReport = (deps: DiscordFeedDeps, server: ServerAlerts, channelId: string, day: string) =>
  changeServerAlerts(deps.db, server, (current) => {
    if (!watchesReport(current, channelId) || current.reported[channelId] === day) {
      return { result: false };
    }
    const reported = { ...current.reported, [channelId]: day };
    return { result: true, next: { ...current, reported } };
  });

const releaseReport = (deps: DiscordFeedDeps, server: ServerAlerts, channelId: string) =>
  changeServerAlerts(deps.db, server, (current) => {
    const reported = { ...current.reported };
    delete reported[channelId];
    return { result: undefined, next: { ...current, reported } };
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
    if (lines.every((line) => line.unread)) continue;
    if (!(await claimReport(deps, server, channelId, today))) continue;
    for (const [i, message] of reportMessages(lines).entries()) {
      const outcome = await sendMessage(deps, app, channelId, message);
      if (i === 0 && outcome === 'sent') posted++;
      if (i === 0 && outcome === 'failed') await releaseReport(deps, server, channelId);
      if (outcome !== 'sent') break;
    }
  }
  return posted;
}

function rotated<T>(items: readonly T[], now: number): T[] {
  const start = Math.floor(now / ROTATION_MS) % (items.length || 1);
  return [...items.slice(start), ...items.slice(0, start)];
}

export async function runChannelAlerts(
  deps: DiscordFeedDeps
): Promise<{ servers: number; alerts: number; reports: number; skipped: number }> {
  const startedAt = deps.now();
  const servers = rotated(await allServerAlerts(deps.db), startedAt);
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
  let skipped = 0;
  for (const server of servers) {
    const app = findDiscordApp(deps.apps, server.applicationId);
    if (!app) continue;
    if (deps.now() - startedAt >= RUN_BUDGET_MS) {
      skipped++;
      continue;
    }
    try {
      alerts += await priceAlerts(deps, app, server, prices);
      reports += await dailyReports(deps, app, server, read);
    } catch (error) {
      deps.log('Discord channel alerts failed for a server', {
        guildId: server.guildId,
        error: String(error),
      });
    }
  }
  if (skipped > 0) deps.log('Discord channel alerts ran out of time', { skipped });
  return { servers: servers.length, alerts, reports, skipped };
}
