import { HOUR_MS } from '@/lib/age';
import type { CharacterPlanet, CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import { hubBooks, type PlanAdviceInput } from '../planAdviceModel';
import type { PlannerSnapshot } from '../goalPlannerModel';
import { PRICES, pi } from '../map/mapFixtures.testutil';

export { PRICES, pi };

export const NOW = Date.parse('2026-10-01T00:00:00Z');
export const SYSTEM = 30000142;
export const HOST = 40000001;
export const GAS = 40000005;

export const AQUEOUS = 2268;
export const IONIC = 2309;
export const MICRO = 2073;
export const WATER = 3645;
export const ELECTROLYTES = 2390;
export const COOLANT = 9832;
export const ROBOTICS = 9848;
export const TEST_CULTURES = 2319;
export const BASE_METALS = 2267;
export const REACTIVE_METALS = 2398;
export const NULLSEC_SYSTEM = 30004759;
export const BARREN = 40000003;

export interface SampleColony {
  id: number;
  type: CharacterPlanet['planet_type'];
  extracts: readonly number[];
  makes: readonly (readonly [typeId: number, count: number])[];
  qty?: number;
  heads?: number;
  level?: number;
  system?: number;
  expiresInHours?: number;
  noDetail?: boolean;
}

const pin = (pinId: number, typeId: number): PlanetPin => ({
  pin_id: pinId,
  type_id: typeId,
  latitude: 0.02 * pinId,
  longitude: 0.5,
});

const FACTORY_PIN = { basic: 2469, advanced: 2470, highTech: 2475 } as const;

export function detailOf(colony: SampleColony): CharacterPlanetDetail {
  const expiresInHours = colony.expiresInHours ?? 70;
  const startedHoursAgo = expiresInHours > 0 ? 2 : 72 - expiresInHours;
  const extractors = colony.extracts.map((product, i): PlanetPin => ({
    ...pin(10 + i, 2848),
    install_time: new Date(NOW - startedHoursAgo * HOUR_MS).toISOString(),
    expiry_time: new Date(NOW + expiresInHours * HOUR_MS).toISOString(),
    extractor_details: {
      heads: Array.from({ length: colony.heads ?? 5 }, (_, h) => ({
        head_id: h,
        latitude: 0,
        longitude: 0,
      })),
      product_type_id: product,
      qty_per_cycle: colony.qty ?? 3_300,
      cycle_time: 1800,
    },
  }));
  const factories = colony.makes.flatMap(([typeId, count], line) =>
    Array.from({ length: count }, (_, i): PlanetPin => {
      const schematic = pi.schematics[String(typeId)];
      return {
        ...pin(20 + line * 10 + i, FACTORY_PIN[schematic.facility]),
        factory_details: { schematic_id: schematic.schematicId },
      };
    })
  );
  const pins = [...extractors, ...factories];
  return {
    pins: [pin(1, 2256), ...pins],
    links: pins.map((each) => ({
      source_pin_id: 1,
      destination_pin_id: each.pin_id,
      link_level: 0,
    })),
    routes: [],
  };
}

export function snapshotOf(colonies: readonly SampleColony[]): PlannerSnapshot {
  return {
    pi,
    nowMs: NOW,
    colonies: colonies.map((colony) => ({
      solar_system_id: colony.system ?? SYSTEM,
      planet_id: colony.id,
      planet_type: colony.type,
      owner_id: 1,
      last_update: '2026-09-30T00:00:00Z',
      upgrade_level: colony.level ?? 5,
      num_pins: 4,
    })),
    details: new Map(
      colonies.filter((colony) => !colony.noDetail).map((colony) => [colony.id, detailOf(colony)])
    ),
    planetRadiusKm: new Map(colonies.map((colony) => [colony.id, 3_000])),
    securityBySystem: new Map([
      [SYSTEM, 0.95],
      [NULLSEC_SYSTEM, -0.4],
    ]),
    customsSkill: 4,
  };
}

export const host = (over: Partial<SampleColony> = {}): SampleColony => ({
  id: HOST,
  type: 'temperate',
  extracts: [AQUEOUS, AQUEOUS],
  makes: [
    [WATER, 2],
    [COOLANT, 1],
  ],
  ...over,
});

export const gas = (over: Partial<SampleColony> = {}): SampleColony => ({
  id: GAS,
  type: 'gas',
  extracts: [IONIC, IONIC],
  makes: [[ELECTROLYTES, 2]],
  ...over,
});

export const barren = (over: Partial<SampleColony> = {}): SampleColony => ({
  id: BARREN,
  type: 'barren',
  extracts: [BASE_METALS, BASE_METALS],
  makes: [[REACTIVE_METALS, 2]],
  ...over,
});

export const NO_PRICES = { prices: {}, buyPrices: {} };

export function planInput(
  colonies: readonly SampleColony[] = [host(), gas()],
  overrides: Partial<PlanAdviceInput> = {}
): PlanAdviceInput {
  return {
    snapshot: snapshotOf(colonies),
    prefs: { restartHours: 72, fallbackRatePerHour: 12_000, customsOverrides: {} },
    books: hubBooks(PRICES, 5),
    market: { kind: 'hub' },
    cadence: { restartDays: 3, haulDays: 1 },
    preference: 'isk',
    recipeFilter: 'any',
    skills: { commandCenterUpgrades: 5, interplanetaryConsolidation: 5 },
    planetNames: new Map([
      [HOST, 'Tanoo I'],
      [GAS, 'Tanoo V'],
    ]),
    ...overrides,
  };
}
