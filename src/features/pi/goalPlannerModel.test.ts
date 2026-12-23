import { HOUR_MS } from '@/lib/age';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import type { CharacterPlanet, CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import { restartCadenceYield } from '@/engine/pi/restartCadence';
import { extractorProgramsFromPins } from '@/engine/pi/colonyPins';
import { colonyBudget } from './colonyBudget';
import { ASSUMED_UNKNOWN_CUSTOMS } from './colonyCustoms';
import {
  DEFAULT_PLANNER_HEADS,
  goalPlannerInput,
  plannerColonies,
  plannerPolicy,
  type PlannerSnapshot,
  type PlannerPrefs,
} from './goalPlannerModel';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

const MICROORGANISMS = 2073;
const AQUEOUS_LIQUIDS = 2268;

const HIGHSEC_SYSTEM = 30000142;
const NULLSEC_SYSTEM = 30004759;
const NOW = Date.parse('2026-10-01T00:00:00Z');

const ECU = 2848;
const LAUNCHPAD = 2256;
const BASIC = 2469;

function ecuPin(pinId: number, product: number, heads: number, qty = 6_000): PlanetPin {
  return {
    pin_id: pinId,
    type_id: ECU,
    latitude: 0.1 * pinId,
    longitude: 0.2,
    install_time: new Date(NOW - 2 * HOUR_MS).toISOString(),
    expiry_time: new Date(NOW + 70 * HOUR_MS).toISOString(),
    extractor_details: {
      heads: Array.from({ length: heads }, (_, i) => ({ head_id: i, latitude: 0, longitude: 0 })),
      product_type_id: product,
      qty_per_cycle: qty,
      cycle_time: 1800,
    },
  };
}

function pin(pinId: number, typeId: number): PlanetPin {
  return { pin_id: pinId, type_id: typeId, latitude: 0.3 * pinId, longitude: 0.5 };
}

function planet(planetId: number, systemId: number, type: CharacterPlanet['planet_type']) {
  return {
    solar_system_id: systemId,
    planet_id: planetId,
    planet_type: type,
    owner_id: 1,
    last_update: '2026-09-30T00:00:00Z',
    upgrade_level: 4,
    num_pins: 4,
  } satisfies CharacterPlanet;
}

const TEMPERATE_ID = 40000001;
const temperateDetail: CharacterPlanetDetail = {
  pins: [
    ecuPin(1, MICROORGANISMS, 7),
    ecuPin(2, MICROORGANISMS, 7),
    pin(3, LAUNCHPAD),
    pin(4, BASIC),
  ],
  links: [
    { source_pin_id: 3, destination_pin_id: 1, link_level: 0 },
    { source_pin_id: 3, destination_pin_id: 4, link_level: 0 },
  ],
  routes: [],
};

const OCEANIC_ID = 40000002;
const oceanicDetail: CharacterPlanetDetail = {
  pins: [pin(1, LAUNCHPAD)],
  links: [],
  routes: [],
};

const GAS_ID = 40000003;

function snapshot(overrides: Partial<PlannerSnapshot> = {}): PlannerSnapshot {
  return {
    pi,
    nowMs: NOW,
    colonies: [
      planet(TEMPERATE_ID, HIGHSEC_SYSTEM, 'temperate'),
      planet(OCEANIC_ID, NULLSEC_SYSTEM, 'oceanic'),
      planet(GAS_ID, NULLSEC_SYSTEM, 'gas'),
    ],
    details: new Map([
      [TEMPERATE_ID, temperateDetail],
      [OCEANIC_ID, oceanicDetail],
    ]),
    planetRadiusKm: new Map([
      [TEMPERATE_ID, 5_000],
      [OCEANIC_ID, 4_000],
      [GAS_ID, 30_000],
    ]),
    securityBySystem: new Map([
      [HIGHSEC_SYSTEM, 0.95],
      [NULLSEC_SYSTEM, -0.4],
    ]),
    customsSkill: 4,
    ...overrides,
  };
}

const PREFS: PlannerPrefs = {
  restartHours: 72,
  fallbackRatePerHour: 4_000,
  customsOverrides: {},
  disabled: new Set(),
};

function measuredAt(hours: number): number {
  const program = extractorProgramsFromPins([ecuPin(1, MICROORGANISMS, 7)])[0];
  return restartCadenceYield({ program, cadences: [hours] })[0].unitsPerHour;
}

describe('plannerColonies', () => {
  it('builds a PlannerColony per colony with detail, budget from its own CC level', () => {
    const rows = plannerColonies(snapshot(), PREFS);
    const temperate = rows.find((row) => row.planetId === TEMPERATE_ID)!;
    expect(temperate.excluded).toBeNull();
    expect(temperate.colony?.budget).toEqual(colonyBudget(4, pi).budget);
    expect(temperate.colony?.planetType).toBe('temperate');
    expect(temperate.colony?.current.p0TypeIds).toEqual([MICROORGANISMS]);
  });

  it('keys ratePerEcu on exactly the P0s the planet type yields', () => {
    const rows = plannerColonies(snapshot(), PREFS);
    const temperate = rows.find((row) => row.planetId === TEMPERATE_ID)!.colony!;
    const local = pi.raw
      .filter((r) => r.planetTypes.includes('temperate'))
      .map((r) => r.typeID)
      .sort((a, b) => a - b);
    expect([...temperate.ratePerEcu.keys()].sort((a, b) => a - b)).toEqual(local);
  });

  it('narrows ratePerEcu to the picked P0s, and ignores an override with none usable', () => {
    const picked = (richness: ReadonlyMap<number, readonly number[]>) =>
      plannerColonies(snapshot(), { ...PREFS, richness }).find(
        (row) => row.planetId === TEMPERATE_ID
      )!.colony!.ratePerEcu;
    expect([...picked(new Map([[TEMPERATE_ID, [MICROORGANISMS]]])).keys()]).toEqual([
      MICROORGANISMS,
    ]);
    const full = plannerColonies(snapshot(), PREFS).find((row) => row.planetId === TEMPERATE_ID)!
      .colony!.ratePerEcu;
    expect(
      [...picked(new Map([[TEMPERATE_ID, [AQUEOUS_LIQUIDS]]])).keys()].sort((a, b) => a - b)
    ).toEqual([MICROORGANISMS, AQUEOUS_LIQUIDS].sort((a, b) => a - b));
    expect(picked(new Map([[TEMPERATE_ID, [999_999]]])).size).toBe(full.size);
    expect(picked(new Map([[OCEANIC_ID, [AQUEOUS_LIQUIDS]]])).size).toBe(full.size);
  });

  it('rates a P0 the colony extracts at its own program re-projected at the restart cadence', () => {
    const temperate = plannerColonies(snapshot(), PREFS).find(
      (row) => row.planetId === TEMPERATE_ID
    )!.colony!;
    const rate = temperate.ratePerEcu.get(MICROORGANISMS)!;
    expect(rate.source).toBe('measured');
    expect(rate.unitsPerHour).toBeCloseTo(measuredAt(72), 6);
    const daily = plannerColonies(snapshot(), { ...PREFS, restartHours: 24 })
      .find((row) => row.planetId === TEMPERATE_ID)!
      .colony!.ratePerEcu.get(MICROORGANISMS)!;
    expect(daily.unitsPerHour).toBeGreaterThan(rate.unitsPerHour);
  });

  it("rates every other P0 at the pilot's own measured mean, and with nothing measured, at the fallback", () => {
    const rows = plannerColonies(snapshot(), PREFS);
    const oceanic = rows.find((row) => row.planetId === OCEANIC_ID)!.colony!;
    expect(oceanic.ratePerEcu.get(AQUEOUS_LIQUIDS)).toEqual({
      unitsPerHour: expect.closeTo(measuredAt(72), 6),
      source: 'own-mean',
    });

    const unmeasured = plannerColonies(
      snapshot({
        details: new Map([
          [TEMPERATE_ID, { ...temperateDetail, pins: temperateDetail.pins.slice(2) }],
          [OCEANIC_ID, oceanicDetail],
        ]),
      }),
      PREFS
    );
    expect(
      unmeasured.find((row) => row.planetId === OCEANIC_ID)!.colony!.ratePerEcu.get(AQUEOUS_LIQUIDS)
    ).toEqual({ unitsPerHour: 4_000, source: 'assumed' });
  });

  it("reads heads off the colony's own ECUs, else the pilot's mean, else a stated default", () => {
    const rows = plannerColonies(snapshot(), PREFS);
    expect(rows.find((row) => row.planetId === TEMPERATE_ID)!.colony!.headsPerExtractor).toBe(7);
    const oceanic = rows.find((row) => row.planetId === OCEANIC_ID)!;
    expect(oceanic.colony!.headsPerExtractor).toBe(7);
    expect(oceanic.headsAssumed).toBe(true);

    const alone = plannerColonies(
      snapshot({
        colonies: [planet(OCEANIC_ID, NULLSEC_SYSTEM, 'oceanic')],
        details: new Map([[OCEANIC_ID, { ...oceanicDetail, links: [] }]]),
      }),
      PREFS
    );
    expect(alone[0].excluded).toBe('no-link-cost');
    expect(DEFAULT_PLANNER_HEADS).toBeGreaterThan(0);
  });

  it("borrows the pilot's own median link cost for a colony with no link to measure", () => {
    const rows = plannerColonies(snapshot(), PREFS);
    const temperate = rows.find((row) => row.planetId === TEMPERATE_ID)!;
    const oceanic = rows.find((row) => row.planetId === OCEANIC_ID)!;
    expect(temperate.linkCostBorrowed).toBe(false);
    expect(oceanic.linkCostBorrowed).toBe(true);
    expect(oceanic.colony!.newLinkCost).toEqual(temperate.colony!.newLinkCost);
  });

  it('lists a colony whose detail never loaded, excluded with that reason', () => {
    const gas = plannerColonies(snapshot(), PREFS).find((row) => row.planetId === GAS_ID)!;
    expect(gas.colony).toBeNull();
    expect(gas.excluded).toBe('no-detail');
    expect(gas.enabled).toBe(false);
  });

  it("charges each colony its system's customs: override first, else the band default after skill", () => {
    const rows = plannerColonies(snapshot(), PREFS);
    const temperate = rows.find((row) => row.planetId === TEMPERATE_ID)!;
    expect(temperate.colony!.taxRate).toBeCloseTo(0.06, 9);
    expect(temperate.taxSource).toEqual({ kind: 'highsec-skill', level: 4 });
    expect(temperate.rateUnknown).toBe(false);

    const oceanic = rows.find((row) => row.planetId === OCEANIC_ID)!;
    expect(oceanic.rateUnknown).toBe(true);
    expect(oceanic.taxAssumed).toBe(true);
    expect(oceanic.colony!.taxRate).toBe(ASSUMED_UNKNOWN_CUSTOMS);
    expect(ASSUMED_UNKNOWN_CUSTOMS).toBe(0.1);

    const overridden = plannerColonies(snapshot(), {
      ...PREFS,
      customsOverrides: { [NULLSEC_SYSTEM]: 0.12 },
    }).find((row) => row.planetId === OCEANIC_ID)!;
    expect(overridden.colony!.taxRate).toBe(0.12);
    expect(overridden.taxOverridden).toBe(true);
    expect(overridden.rateUnknown).toBe(false);
    expect(overridden.taxAssumed).toBe(false);
  });

  it("charges a colony its own exception, not its neighbour's", () => {
    const rows = plannerColonies({ ...snapshot(), colonyRates: { [OCEANIC_ID]: 0.05 } }, PREFS);
    expect(rows.find((row) => row.planetId === OCEANIC_ID)!.colony!.taxRate).toBe(0.05);
    expect(rows.find((row) => row.planetId === TEMPERATE_ID)!.colony!.taxRate).toBeCloseTo(0.06, 9);
  });

  it('marks a colony the pilot switched off as not enabled, and goalPlannerInput leaves it out', () => {
    const rows = plannerColonies(snapshot(), { ...PREFS, disabled: new Set([OCEANIC_ID]) });
    expect(rows.find((row) => row.planetId === OCEANIC_ID)!.enabled).toBe(false);
    expect(goalPlannerInput(rows).map((c) => c.planetId)).toEqual([TEMPERATE_ID]);
  });
});

describe('plannerPolicy', () => {
  it('runs up to two ECUs and buys exactly the tiers the pilot allows', () => {
    expect(plannerPolicy({ maxP0Types: 1, buyTiers: [] })).toMatchObject({
      maxEcusPerColony: 2,
      maxP0TypesPerColony: 1,
      buyTiers: [],
    });
    expect(plannerPolicy({ maxP0Types: 2, buyTiers: [1, 3] }).buyTiers).toEqual([1, 3]);
  });
});
