import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { piTier } from '@/engine/pi/chain';
import { HOUR_MS } from '@/lib/age';
import { buildPlanAdvice, hubBooks, type PlanAdviceInput } from './planAdviceModel';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;
const NOW = Date.parse('2026-10-01T00:00:00Z');
const AQUEOUS = 2268;
const WATER = 3645;
const ELECTROLYTES = 2390;
const COOLANT = 9832;
const SYSTEM = 30000142;

const PRICE = [5, 500, 9_000, 100_000, 1_000_000];
const prices = Object.fromEntries(
  [...pi.raw.map((raw) => raw.typeID), ...Object.keys(pi.schematics).map(Number)].map((id) => [
    id,
    PRICE[piTier(id, pi)],
  ])
);

function adviceFor(
  factories: readonly (readonly [typeId: number, count: number])[],
  stopsInHours: number,
  electrolytesPrice = PRICE[1]
) {
  const detail: CharacterPlanetDetail = {
    pins: [
      { pin_id: 1, type_id: 2256, latitude: 0.4, longitude: 1.4 },
      {
        pin_id: 2,
        type_id: 2848,
        latitude: 0.3,
        longitude: 1.1,
        install_time: new Date(NOW + (stopsInHours - 72) * HOUR_MS).toISOString(),
        expiry_time: new Date(NOW + stopsInHours * HOUR_MS).toISOString(),
        extractor_details: {
          heads: [{ head_id: 0, latitude: 0, longitude: 0 }],
          product_type_id: AQUEOUS,
          qty_per_cycle: 12_000,
          cycle_time: 1800,
        },
      },
      ...factories.flatMap(([typeId, count], kind) =>
        Array.from({ length: count }, (_, i) => ({
          pin_id: 10 + kind * 10 + i,
          type_id: piTier(typeId, pi) === 1 ? 2469 : 2470,
          latitude: 0.42,
          longitude: 1.45,
          schematic_id: pi.schematics[String(typeId)].schematicId,
        }))
      ),
    ],
    links: [],
    routes: [],
  };
  const planet: CharacterPlanet = {
    solar_system_id: SYSTEM,
    planet_id: 1,
    planet_type: 'temperate',
    owner_id: 1,
    last_update: new Date(NOW - HOUR_MS).toISOString(),
    upgrade_level: 5,
    num_pins: 5,
  };
  const book = { ...prices, [ELECTROLYTES]: electrolytesPrice };
  const input: PlanAdviceInput = {
    snapshot: {
      pi,
      nowMs: NOW,
      colonies: [planet],
      details: new Map([[1, detail]]),
      planetRadiusKm: new Map([[1, 5_000]]),
      securityBySystem: new Map([[SYSTEM, 0.95]]),
      customsSkill: 0,
    },
    prefs: { restartHours: 72, fallbackRatePerHour: 12_000, customsOverrides: {} },
    books: hubBooks({ prices: book, buyPrices: book }, 5),
    market: { kind: 'hub' },
    cadence: { restartDays: 3, haulDays: 1 },
    preference: 'isk',
    recipeFilter: 'any',
    skills: { commandCenterUpgrades: 5, interplanetaryConsolidation: 5 },
  };
  return { colony: buildPlanAdvice(input).colonies[0], salesTaxPct: input.books.salesTaxPct };
}

const restartGain = (result: ReturnType<typeof adviceFor>) =>
  result.colony.quickWins.find((win) => win.detail.kind === 'restart')!.gainPerDay!;

describe('what a colony earns', () => {
  it('counts nothing for a factory whose raw material is not extracted there', () => {
    const plain = adviceFor([[WATER, 2]], 40).colony.todayPerDay!;
    const withIdle = adviceFor(
      [
        [WATER, 2],
        [ELECTROLYTES, 2],
      ],
      40
    ).colony.todayPerDay!;
    expect(withIdle).toBeCloseTo(plain, 4);
  });

  it('takes hauled-in inputs off the restart gain, at what they would have sold for', () => {
    const coolant = [
      [WATER, 2],
      [COOLANT, 1],
    ] as const;
    const cheap = adviceFor(coolant, -3, 500);
    const dear = adviceFor(coolant, -3, 700);
    const perDay = 40 * 24;
    expect(restartGain(cheap) - restartGain(dear)).toBeCloseTo(
      perDay * 200 * (1 - cheap.salesTaxPct / 100),
      2
    );
  });
});
