import { describe, expect, it } from 'vitest';
import type { PlanetPin, PlanetRoute } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { forecastColony, forecastHoursToFull } from './forecast';

const T0 = Date.parse('2026-12-01T00:00:00Z');
const RAW = 2268;
const MID = 2390;
const TOP = 3689;
const PAD = 1;
const FACTORY = 2;
const ECU = 3;

const pi = {
  raw: [{ typeID: RAW, name: 'Raw', volume: 1 }],
  schematics: {
    [MID]: {
      schematicId: 10,
      cycleTime: 3600,
      quantity: 20,
      volume: 1,
      inputs: [{ typeID: RAW, quantity: 100 }],
    },
    [TOP]: {
      schematicId: 11,
      cycleTime: 3600,
      quantity: 5,
      volume: 1,
      inputs: [{ typeID: MID, quantity: 20 }],
    },
  },
  infrastructure: {
    pinKindByTypeId: { [PAD]: 'launchpad', [ECU]: 'extractorControlUnit' },
    pins: { launchpad: { capacity: 1000 } },
    commandCenterTypeIds: [],
  },
} as unknown as PiData;

const pin = (pin_id: number, type_id: number, extra: Partial<PlanetPin> = {}): PlanetPin => ({
  pin_id,
  type_id,
  latitude: 0,
  longitude: 0,
  ...extra,
});
const pad = (contents: [number, number][] = []) =>
  pin(1, PAD, { contents: contents.map(([type_id, amount]) => ({ type_id, amount })) });
const factory = (id: number, schematicId: number) =>
  pin(id, FACTORY, { schematic_id: schematicId });
const extractor = (expiryMs: number) =>
  pin(9, ECU, {
    install_time: new Date(T0).toISOString(),
    expiry_time: new Date(expiryMs).toISOString(),
    extractor_details: { heads: [], cycle_time: 3600, qty_per_cycle: 500, product_type_id: RAW },
  });
const route = (
  source: number,
  destination: number,
  type: number,
  quantity: number
): PlanetRoute => ({
  route_id: source * 100 + destination,
  source_pin_id: source,
  destination_pin_id: destination,
  content_type_id: type,
  quantity,
});
const run = (pins: PlanetPin[], routes: PlanetRoute[], nowMs = T0) =>
  forecastColony({ pins, routes, pi, snapshotMs: T0, nowMs });

describe('forecastColony', () => {
  it('says when a buffer fills', () => {
    const result = run([pad([[RAW, 900]]), extractor(T0 + DAY_MS)], [route(9, 1, RAW, 500)]);
    expect(result?.fills).toEqual([{ pinId: 1, typeId: PAD, atMs: T0 + HOUR_MS }]);
    expect(forecastHoursToFull(result!, T0)).toBe(1);
  });

  it('says when a factory starves and names the input', () => {
    const result = run(
      [pad([[RAW, 250]]), factory(2, 10)],
      [route(1, 2, RAW, 100), route(2, 1, MID, 20)]
    );
    expect(result?.factories).toEqual([
      {
        schematicId: 10,
        outputTypeId: MID,
        count: 1,
        dryAtMs: T0 + 2 * HOUR_MS,
        missingTypeId: RAW,
      },
    ]);
  });

  it('follows a factory fed by another factory', () => {
    const result = run(
      [pad([[RAW, 200]]), factory(2, 10), factory(3, 11)],
      [route(1, 2, RAW, 100), route(2, 3, MID, 20), route(3, 1, TOP, 5)]
    );
    expect(result?.factories.map((f) => [f.schematicId, f.dryAtMs, f.missingTypeId])).toEqual([
      [10, T0 + 2 * HOUR_MS, RAW],
      [11, T0 + 3 * HOUR_MS, MID],
    ]);
  });

  it('stops at the last extractor expiry', () => {
    const result = run([pad(), extractor(T0 + HOUR_MS / 2)], [route(9, 1, RAW, 500)], T0 + DAY_MS);
    expect(result?.horizonMs).toBe(T0 + HOUR_MS / 2);
    expect(result?.fills).toEqual([]);
    expect(forecastHoursToFull(result!, T0 + DAY_MS)).toBeNull();
  });

  it('gives no forecast for a stale snapshot, missing route or missing baseline', () => {
    const pins = [pad(), extractor(T0 + DAY_MS)];
    expect(run(pins, [route(9, 1, RAW, 500)], T0 + 15 * DAY_MS)).toBeNull();
    expect(run(pins, [])).toBeNull();
    const noBaseline = pin(9, ECU, { extractor_details: { heads: [], product_type_id: RAW } });
    expect(run([pad(), noBaseline], [route(9, 1, RAW, 500)])).toBeNull();
    expect(run([pad(), factory(2, 10)], [route(2, 1, MID, 20)])).toBeNull();
  });

  it('reports an already full pad and ignores a detail older than the colony', () => {
    const pins = [pad([[RAW, 1000]]), extractor(T0 + HOUR_MS / 2)];
    const routes = [route(9, 1, RAW, 500)];
    expect(run(pins, routes)?.fills[0]?.atMs).toBe(T0);
    expect(
      forecastColony({ pins, routes, pi, snapshotMs: T0, nowMs: T0, detailFetchedMs: T0 - 1 })
    ).toBeNull();
  });

  it('keeps draining stock when every extractor stopped before the snapshot', () => {
    const result = run(
      [pad([[RAW, 100]]), extractor(T0), factory(2, 10)],
      [route(9, 1, RAW, 500), route(1, 2, RAW, 100), route(2, 1, MID, 20)]
    );
    expect(result?.factories[0]?.dryAtMs).toBe(T0 + HOUR_MS);
  });
});
