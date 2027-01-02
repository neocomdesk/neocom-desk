import { forEachSnapshotHub } from './forEachSnapshotHub.js';
import { isPlainRecord } from './guards.js';
import { buildHubFillRollup, HUB_FILL_DAYS, HUB_FILL_HUB_IDS } from './hubFillRollup.js';
import { parseHubActivityDay, type HubActivityDay } from './hubOrderActivity.js';
import { hubActivityDayKey, type R2Deps } from './publicDataHubActivity.js';
import { DAY_MS, utcDay } from './timeConstants.js';

const LOOKBACK_DAYS = HUB_FILL_DAYS * 2;

const HEADERS = { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' };

export function hubFillsKey(stationId: number): string {
  return `hub-fills/${stationId}.json`;
}

async function publishStation(deps: R2Deps, stationId: number, now: number): Promise<void> {
  const published = await deps.get(hubFillsKey(stationId));
  if (isPlainRecord(published) && published.builtOn === utcDay(now)) return;
  const days: HubActivityDay[] = [];
  for (let back = 1; back <= LOOKBACK_DAYS; back += 1) {
    const day = utcDay(now - back * DAY_MS);
    const parsed = parseHubActivityDay(await deps.get(hubActivityDayKey(stationId, day)));
    if (parsed) days.push(parsed);
    const rollup = days.length >= HUB_FILL_DAYS ? buildHubFillRollup(stationId, days) : null;
    if (rollup) {
      await deps.put(
        hubFillsKey(stationId),
        JSON.stringify({ ...rollup, builtOn: utcDay(now) }),
        HEADERS
      );
      console.info('Hub fills', { stationId, from: rollup.from, to: rollup.to });
      return;
    }
  }
}

export async function publishHubFills(deps: R2Deps, now: number): Promise<void> {
  await forEachSnapshotHub('Hub fills', async (hub) => {
    if (HUB_FILL_HUB_IDS.some((id) => id === hub.id))
      await publishStation(deps, hub.stationId, now);
  });
}
