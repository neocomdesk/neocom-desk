import { describe, expect, it } from 'vitest';
import { SNAPSHOT_HUBS } from './marketOpenPrices.js';
import { hubActivityDayKey } from './publicDataHubActivity.js';
import { hubFillsKey, publishHubFills } from './publicDataHubFills.js';
import { DAY_MS, utcDay } from './timeConstants.js';

const NOW = Date.parse('2027-01-01T06:00:00Z');
const JITA = SNAPSHOT_HUBS[0].stationId;

function fakeR2() {
  const objects = new Map<string, string>();
  const reads: string[] = [];
  return {
    objects,
    reads,
    get: async (key: string) => {
      reads.push(key);
      const body = objects.get(key);
      return body === undefined ? null : JSON.parse(body);
    },
    put: async (key: string, body: Buffer | string) => {
      objects.set(key, body.toString());
    },
  };
}

function seed(r2: ReturnType<typeof fakeR2>, stationId: number, days: number) {
  for (let back = 1; back <= days; back += 1) {
    const date = utcDay(NOW - back * DAY_MS);
    const side = [2, 20, 1, 0, 0, 0, 0, 0];
    r2.objects.set(
      hubActivityDayKey(stationId, date),
      JSON.stringify({
        stationId,
        day: date,
        lastAsOf: 1,
        pairs: 48,
        spanMinutes: 1440,
        types: { 34: [side, side] },
      })
    );
  }
}

describe('publishHubFills', () => {
  it('publishes the seven full days before today for a hub', async () => {
    const r2 = fakeR2();
    seed(r2, JITA, 9);
    await publishHubFills(r2, NOW);
    expect(JSON.parse(r2.objects.get(hubFillsKey(JITA))!)).toMatchObject({
      from: '2026-12-25',
      to: '2026-12-31',
      types: { 34: [14, 140, 14, 140, 0] },
    });
  });

  it('publishes every snapshot hub, Rens and Hek included', async () => {
    const r2 = fakeR2();
    for (const hub of SNAPSHOT_HUBS) seed(r2, hub.stationId, 9);
    await publishHubFills(r2, NOW);
    for (const hub of SNAPSHOT_HUBS) expect(r2.objects.has(hubFillsKey(hub.stationId))).toBe(true);
  });

  it('writes no rollup for a hub short of seven days', async () => {
    const r2 = fakeR2();
    seed(r2, JITA, 6);
    await publishHubFills(r2, NOW);
    expect(r2.objects.has(hubFillsKey(JITA))).toBe(false);
  });

  it('reads no day files after building once today, even with yesterday missing', async () => {
    const r2 = fakeR2();
    seed(r2, JITA, 9);
    r2.objects.delete(hubActivityDayKey(JITA, '2026-12-31'));
    await publishHubFills(r2, NOW);
    r2.reads.length = 0;
    await publishHubFills(r2, NOW);
    expect(r2.reads.filter((key) => key.startsWith(`hub-activity/${JITA}/`))).toEqual([]);
  });
});
