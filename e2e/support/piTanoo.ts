import type { Page } from '@playwright/test';
import { CHARACTER_ID, SCOPES } from './fixtureData';
import { signInAndGoto } from './authSeed';
import { mockPiSkills } from './piColonies';
import { mockJitaPrices } from './piPrices';

const HOUR = 3_600_000;
const TANOO = 30000001;
const JARK = 30000004;
const SASTA = 30000005;

const LAUNCHPAD = 2256;
const EXTRACTOR = 2848;
const BASIC = 2469;
const ADVANCED = 2470;

const AQUEOUS = 2268;
const BASE_METALS = 2267;
const IONIC = 2309;
const NOBLE_GAS = 2310;
const FELSIC_MAGMA = 2307;

const WATER_ITEM = 3645;
const ELECTROLYTES_ITEM = 2390;

const WATER = 121;
const REACTIVE_METALS = 126;
const ELECTROLYTES = 123;
const OXYGEN = 124;
const COOLANT = 66;
const SILICON = 130;

const RECIPES: Readonly<
  Record<
    number,
    { output: number; quantity: number; inputs: readonly (readonly [number, number])[] }
  >
> = {
  [WATER]: { output: WATER_ITEM, quantity: 20, inputs: [[AQUEOUS, 3000]] },
  [REACTIVE_METALS]: { output: 2398, quantity: 20, inputs: [[BASE_METALS, 3000]] },
  [ELECTROLYTES]: { output: ELECTROLYTES_ITEM, quantity: 20, inputs: [[IONIC, 3000]] },
  [OXYGEN]: { output: 3683, quantity: 20, inputs: [[NOBLE_GAS, 3000]] },
  [SILICON]: { output: 9828, quantity: 20, inputs: [[FELSIC_MAGMA, 3000]] },
  [COOLANT]: {
    output: 9832,
    quantity: 5,
    inputs: [
      [ELECTROLYTES_ITEM, 40],
      [WATER_ITEM, 40],
    ],
  },
};

interface TanooColony {
  planetId: number;
  systemId: number;
  type: string;
  level?: number;
  extractors: readonly { product: number; heads: number }[];
  stopsInHours: number;
  factories: readonly { schematic: number; count: number; advanced?: boolean }[];
  stored?: readonly { type_id: number; amount: number }[];
}

export const TANOO_COLONIES: readonly TanooColony[] = [
  {
    planetId: 40000002,
    systemId: TANOO,
    type: 'temperate',
    extractors: [{ product: AQUEOUS, heads: 9 }],
    stopsInHours: -3,
    factories: [
      { schematic: WATER, count: 2 },
      { schematic: COOLANT, count: 1, advanced: true },
    ],
    stored: [
      { type_id: ELECTROLYTES_ITEM, amount: 760 },
      { type_id: WATER_ITEM, amount: 1200 },
    ],
  },
  {
    planetId: 40000005,
    systemId: TANOO,
    type: 'temperate',
    extractors: [{ product: AQUEOUS, heads: 8 }],
    stopsInHours: 44,
    factories: [{ schematic: WATER, count: 4 }],
  },
  {
    planetId: 40000007,
    systemId: TANOO,
    type: 'barren',
    extractors: [
      { product: BASE_METALS, heads: 8 },
      { product: BASE_METALS, heads: 8 },
    ],
    stopsInHours: 6,
    factories: [{ schematic: REACTIVE_METALS, count: 4 }],
    stored: [{ type_id: BASE_METALS, amount: 200_000 }],
  },
  {
    planetId: 40000008,
    systemId: TANOO,
    type: 'oceanic',
    extractors: [
      { product: AQUEOUS, heads: 8 },
      { product: AQUEOUS, heads: 8 },
    ],
    stopsInHours: 40,
    factories: [{ schematic: WATER, count: 4 }],
    stored: [{ type_id: AQUEOUS, amount: 500_000 }],
  },
  {
    planetId: 40000011,
    systemId: TANOO,
    type: 'gas',
    level: 5,
    extractors: [
      { product: IONIC, heads: 7 },
      { product: NOBLE_GAS, heads: 5 },
    ],
    stopsInHours: 52,
    factories: [
      { schematic: ELECTROLYTES, count: 3 },
      { schematic: OXYGEN, count: 1 },
      { schematic: REACTIVE_METALS, count: 2 },
    ],
    stored: [
      { type_id: ELECTROLYTES_ITEM, amount: 45_600 },
      { type_id: IONIC, amount: 100_000 },
    ],
  },
  {
    planetId: 40000017,
    systemId: TANOO,
    type: 'oceanic',
    extractors: [{ product: AQUEOUS, heads: 9 }],
    stopsInHours: 60,
    factories: [
      { schematic: WATER, count: 2 },
      { schematic: ELECTROLYTES, count: 2 },
    ],
    stored: [{ type_id: AQUEOUS, amount: 100_000 }],
  },
];

function route(source: number, destination: number, typeId: number, quantity: number) {
  return {
    route_id: source * 10_000 + destination * 10 + (typeId % 10),
    source_pin_id: source,
    destination_pin_id: destination,
    content_type_id: typeId,
    quantity,
  };
}

function tanooDetail(colony: TanooColony, now: number) {
  const extractors = colony.extractors.map(({ product, heads }, i) => ({
    pin_id: 100 + i,
    type_id: EXTRACTOR,
    latitude: 0.3 + i * 0.05,
    longitude: 1.1 + i * 0.07,
    install_time: new Date(now + (colony.stopsInHours - 72) * HOUR).toISOString(),
    expiry_time: new Date(now + colony.stopsInHours * HOUR).toISOString(),
    extractor_details: {
      heads: Array.from({ length: heads }, (_, head_id) => ({
        head_id,
        latitude: 0.3,
        longitude: 1.1,
      })),
      product_type_id: product,
      qty_per_cycle: heads * 900,
      cycle_time: 1800,
    },
  }));
  const factories = colony.factories.flatMap(({ schematic, count, advanced }, kind) =>
    Array.from({ length: count }, (_, i) => ({
      pin_id: 200 + kind * 20 + i,
      type_id: advanced ? ADVANCED : BASIC,
      latitude: 0.42 + kind * 0.03,
      longitude: 1.45 + i * 0.03,
      schematic_id: schematic,
    }))
  );
  const launchpad = {
    pin_id: 1,
    type_id: LAUNCHPAD,
    latitude: 0.4,
    longitude: 1.4,
    ...(colony.stored ? { contents: colony.stored } : {}),
  };
  return {
    pins: [launchpad, ...extractors, ...factories],
    links: [...extractors, ...factories].map(({ pin_id }) => ({
      source_pin_id: 1,
      destination_pin_id: pin_id,
      link_level: 0,
    })),
    routes: [
      ...extractors.map(({ pin_id, extractor_details }) =>
        route(pin_id, 1, extractor_details.product_type_id, extractor_details.qty_per_cycle)
      ),
      ...factories.flatMap(({ pin_id, schematic_id }) => {
        const { output, quantity, inputs } = RECIPES[schematic_id];
        return [
          route(pin_id, 1, output, quantity),
          ...inputs.map(([typeId, units]) => route(1, pin_id, typeId, units)),
        ];
      }),
    ],
  };
}

function colonyHead(colony: TanooColony, owner: number, updatedAt: number) {
  return {
    solar_system_id: colony.systemId,
    planet_id: colony.planetId,
    planet_type: colony.type,
    owner_id: owner,
    last_update: new Date(updatedAt).toISOString(),
    upgrade_level: colony.level ?? 4,
    num_pins: colony.extractors.length + 1,
  };
}

export async function mockTanooColonies(
  page: Page,
  colonies: readonly TanooColony[] = TANOO_COLONIES
): Promise<void> {
  const now = Date.now();
  await page.route(`https://esi.evetech.net/characters/${CHARACTER_ID}/planets**`, (route) => {
    const id = /\/planets\/(\d+)\/?$/.exec(new URL(route.request().url()).pathname)?.[1];
    const one = colonies.find((colony) => colony.planetId === Number(id));
    const body = id
      ? one && tanooDetail(one, now)
      : colonies.map((colony) => colonyHead(colony, CHARACTER_ID, now - HOUR));
    return route.fulfill({
      status: body ? 200 : 404,
      contentType: 'application/json',
      body: JSON.stringify(body ?? {}),
    });
  });
}

const ALTS = [
  {
    id: 90000021,
    name: 'Orsa Tellemar',
    colonies: [
      {
        planetId: 40000193,
        systemId: SASTA,
        type: 'lava',
        extractors: [{ product: FELSIC_MAGMA, heads: 8 }],
        stopsInHours: -5,
        factories: [{ schematic: SILICON, count: 2 }],
      },
      {
        planetId: 40000191,
        systemId: SASTA,
        type: 'barren',
        extractors: [{ product: BASE_METALS, heads: 8 }],
        stopsInHours: 31,
        factories: [{ schematic: REACTIVE_METALS, count: 2 }],
      },
    ],
  },
  {
    id: 90000022,
    name: 'Ilen Varro',
    colonies: [
      {
        planetId: 40000132,
        systemId: JARK,
        type: 'temperate',
        extractors: [{ product: AQUEOUS, heads: 9 }],
        stopsInHours: 3,
        factories: [{ schematic: WATER, count: 2 }],
      },
    ],
  },
] as const;

export async function seedTanooAlts(page: Page): Promise<void> {
  const now = Date.now();
  const rows = ALTS.map((alt) => ({
    character: { characterId: alt.id, name: alt.name, ownerHash: `HASH${alt.id}`, addedAt: now },
    token: {
      characterId: alt.id,
      accessToken: 'alt-access',
      refreshToken: 'fake-refresh',
      expiresAt: now + HOUR,
      scopes: [...SCOPES],
    },
    cache: [
      {
        characterId: alt.id,
        key: 'planets',
        value: alt.colonies.map((colony) => colonyHead(colony, alt.id, now - HOUR)),
        fetchedAt: now - HOUR,
      },
      ...alt.colonies.map((colony) => ({
        characterId: alt.id,
        key: `planet:${colony.planetId}`,
        value: tanooDetail(colony, now),
        fetchedAt: now - HOUR,
      })),
    ],
  }));
  await page.evaluate(async (seed) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('neocom');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const tx = database.transaction(['characters', 'tokens', 'esiCache'], 'readwrite');
      for (const row of seed) {
        tx.objectStore('characters').put(row.character);
        tx.objectStore('tokens').put(row.token);
        for (const entry of row.cache) tx.objectStore('esiCache').put(entry);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    database.close();
  }, rows);
  await page.route(/esi\.evetech\.net\/characters\/900000(21|22)\//, (route) => {
    const [, id, planetId] =
      /\/characters\/(\d+)\/planets(?:\/(\d+))?/.exec(route.request().url()) ?? [];
    const alt = ALTS.find((candidate) => String(candidate.id) === id);
    const colony = alt?.colonies.find((candidate) => String(candidate.planetId) === planetId);
    if (alt && planetId === undefined)
      return route.fulfill({
        json: alt.colonies.map((each) => colonyHead(each, alt.id, now - HOUR)),
      });
    if (colony) return route.fulfill({ json: tanooDetail(colony, now) });
    return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
  });
}

export async function openTanoo(
  page: Page,
  path: string,
  options: { alts?: boolean; colonies?: readonly TanooColony[] } = {}
): Promise<void> {
  await signInAndGoto(page, './planetary-industry/map');
  await mockTanooColonies(page, options.colonies);
  await mockPiSkills(page, 5);
  await mockJitaPrices(page);
  if (options.alts) await seedTanooAlts(page);
  await page.goto(path);
}
