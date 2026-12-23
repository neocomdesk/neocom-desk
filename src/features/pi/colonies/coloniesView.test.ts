import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PiData } from '@/sde/types';
import type { CharacterPlanet, CharacterPlanetDetail, PlanetType } from '@/esi/endpoints';
import { piTier } from '@/engine/pi/chain';
import { quickWin, type QuickWinDetail } from '@/engine/pi/planAdvice';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { buildPlanAdvice, hubBooks, type PlanAdviceInput } from '../planAdviceModel';
import { factoryOffers, plannedFactoryId, type FactoryOffer } from '../plannedFactory';
import { colonyCheckRow, rowAdvice, type ColonyEntry, type RowAdvice } from './coloniesModel';
import {
  buildColoniesView,
  colonyTickId,
  pruneColonyTicks,
  type ColoniesViewInput,
} from './coloniesView';

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;

const NOW = Date.parse('2026-10-01T00:00:00Z');
const OPENED = NOW - HOUR_MS;
const ME = 1;
const ORSA = 2;

const AQUEOUS = 2268;
const BASE_METALS = 2267;
const IONIC = 2309;
const NOBLE_GAS = 2310;
const WATER = 3645;
const REACTIVE_METALS = 2398;
const ELECTROLYTES = 2390;
const OXYGEN = 3683;
const COOLANT = 9832;

interface Colony {
  id: number;
  type?: PlanetType;
  extractors?: readonly (readonly [product: number, heads: number])[];
  stops?: number;
  factories?: readonly (readonly [product: number, count: number])[];
  stored?: readonly { type_id: number; amount: number }[];
  routed?: boolean;
}

const TANOO_1: Colony = {
  id: 1,
  extractors: [[AQUEOUS, 9]],
  stops: -3,
  factories: [
    [WATER, 2],
    [COOLANT, 1],
  ],
  stored: [{ type_id: ELECTROLYTES, amount: 760 }],
};
const TANOO_5: Colony = {
  id: 5,
  type: 'gas',
  extractors: [
    [IONIC, 7],
    [NOBLE_GAS, 7],
  ],
  stops: 52,
  factories: [
    [ELECTROLYTES, 4],
    [OXYGEN, 1],
    [REACTIVE_METALS, 2],
  ],
  stored: [{ type_id: ELECTROLYTES, amount: 38_000 }],
};
const TANOO: readonly Colony[] = [
  TANOO_1,
  {
    id: 2,
    extractors: [[AQUEOUS, 8]],
    stops: 44,
    factories: [
      [WATER, 2],
      [ELECTROLYTES, 1],
    ],
  },
  {
    id: 3,
    type: 'barren',
    extractors: [
      [BASE_METALS, 8],
      [BASE_METALS, 8],
    ],
    stops: 6,
    factories: [[REACTIVE_METALS, 4]],
  },
  {
    id: 4,
    type: 'oceanic',
    extractors: [
      [AQUEOUS, 8],
      [AQUEOUS, 8],
    ],
    stops: 40,
    factories: [[WATER, 4]],
  },
  TANOO_5,
  {
    id: 6,
    type: 'oceanic',
    extractors: [[AQUEOUS, 9]],
    stops: 60,
    factories: [
      [WATER, 2],
      [ELECTROLYTES, 2],
    ],
  },
];

const planetOf = (colony: Colony): CharacterPlanet => ({
  solar_system_id: 30000001,
  planet_id: colony.id,
  planet_type: colony.type ?? 'temperate',
  owner_id: ME,
  last_update: new Date(OPENED).toISOString(),
  upgrade_level: 4,
  num_pins: 5,
});

function detailOf(colony: Colony): CharacterPlanetDetail {
  const stops = colony.stops ?? 60;
  const extractors = (colony.extractors ?? []).map(([product, heads], i) => ({
    pin_id: 100 + i,
    type_id: 2848,
    latitude: 0.3 + i * 0.05,
    longitude: 1.1 + i * 0.07,
    install_time: new Date(NOW + (stops - 72) * HOUR_MS).toISOString(),
    expiry_time: new Date(NOW + stops * HOUR_MS).toISOString(),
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
  const factories = (colony.factories ?? []).flatMap(([product, count], kind) =>
    Array.from({ length: count }, (_, i) => ({
      pin_id: 200 + kind * 20 + i,
      type_id: piTier(product, pi) === 1 ? 2469 : 2470,
      latitude: 0.42 + kind * 0.03,
      longitude: 1.45 + i * 0.03,
      schematic_id: pi.schematics[String(product)].schematicId,
    }))
  );
  const products = new Map(
    Object.entries(pi.schematics).map(([typeId, each]) => [each.schematicId, Number(typeId)])
  );
  const route = (from: number, to: number, type: number, quantity: number) => ({
    route_id: from * 1000 + to + type,
    source_pin_id: from,
    destination_pin_id: to,
    content_type_id: type,
    quantity,
  });
  return {
    pins: [
      {
        pin_id: 1,
        type_id: 2256,
        latitude: 0.4,
        longitude: 1.4,
        contents: [...(colony.stored ?? [])],
      },
      ...extractors,
      ...factories,
    ],
    links: [...extractors, ...factories].map(({ pin_id }) => ({
      source_pin_id: 1,
      destination_pin_id: pin_id,
      link_level: 0,
    })),
    routes: colony.routed
      ? [
          ...extractors.map((pin) =>
            route(pin.pin_id, 1, pin.extractor_details.product_type_id, 1_000)
          ),
          ...factories.flatMap(({ pin_id, schematic_id }) => {
            const product = products.get(schematic_id)!;
            const schematic = pi.schematics[String(product)];
            return [
              route(pin_id, 1, product, schematic.quantity),
              ...schematic.inputs.map((line) => route(1, pin_id, line.typeID, line.quantity)),
            ];
          }),
        ]
      : [],
  };
}

const BY_TIER = [5, 760, 14_000, 100_000, 1_900_000];
const prices = Object.fromEntries(
  [...pi.raw.map((raw) => raw.typeID), ...Object.keys(pi.schematics).map(Number)].map((id) => [
    id,
    BY_TIER[piTier(id, pi)],
  ])
);

function adviceInput(colonies: readonly Colony[], priced = true): PlanAdviceInput {
  return {
    snapshot: {
      pi,
      nowMs: NOW,
      colonies: colonies.map(planetOf),
      details: new Map(colonies.map((colony) => [colony.id, detailOf(colony)])),
      planetRadiusKm: new Map(colonies.map((colony) => [colony.id, 5_000])),
      securityBySystem: new Map([[30000001, 0.95]]),
      customsSkill: 4,
    },
    prefs: { restartHours: 72, fallbackRatePerHour: 12_000, customsOverrides: {} },
    books: hubBooks(priced ? { prices, buyPrices: prices } : { prices: {}, buyPrices: {} }, 5),
    market: { kind: 'hub' },
    cadence: { restartDays: 3, haulDays: 1 },
    preference: 'isk',
    recipeFilter: 'any',
    skills: { commandCenterUpgrades: 4, interplanetaryConsolidation: 5 },
  };
}

interface EntryOptions {
  characterId?: number;
  advice?: RowAdvice | null;
  haulHours?: number;
  expectedIdle?: number | null;
  detail?: CharacterPlanetDetail | null;
}

function entryOf(colony: Colony, options: EntryOptions = {}): ColonyEntry {
  const planet = planetOf(colony);
  const detail = options.detail === undefined ? detailOf(colony) : options.detail;
  return {
    planet,
    detail,
    fetchedAtMs: NOW,
    adviceReady: true,
    row: colonyCheckRow({
      characterId: options.characterId ?? ME,
      planet,
      detail,
      detailFetchedAt: new Date(NOW),
      pi,
      radiusKm: 5_000,
      nowMs: NOW,
      windowMs: DAY_MS,
      haulHours: options.haulHours ?? 24,
      advice: options.advice ?? null,
      expectedIdle: options.expectedIdle ?? null,
    }),
  };
}

const viewOf = (colonies: readonly ColonyEntry[], overrides: Partial<ColoniesViewInput> = {}) =>
  buildColoniesView({
    characterId: ME,
    colonies,
    pi,
    nowMs: NOW,
    windowMs: DAY_MS,
    adviceState: 'ready',
    offers: [],
    plannedIds: [],
    tickedIds: [],
    supplyDays: 1,
    supplyExcluded: new Set(),
    ...overrides,
  });

const rowsOf = (view: ReturnType<typeof viewOf>) => view.groups.flatMap((group) => group.rows);
const rowOf = (view: ReturnType<typeof viewOf>, planetId: number) =>
  rowsOf(view).find((row) => row.planetId === planetId)!;
const advised = (planetId: number, details: [QuickWinDetail, number | null][], today = 1_000) => ({
  quickWins: details.map(([detail, gain]) => quickWin(planetId, detail, gain)),
  todayPerDay: today,
});

const restart = (reason: 'stopped' | 'decayed'): QuickWinDetail => ({
  kind: 'restart',
  reason,
  extractors: 1,
  resourceTypeIds: [AQUEOUS],
});
const idle = (pinCount: number, headsToAdd: number | null): QuickWinDetail => ({
  kind: 'idle-factories',
  pinCount,
  freed: { cpu: 0, powergrid: 0 },
  wouldFeed: 1,
  headsToAdd,
  resourceTypeId: AQUEOUS,
});
const coolantRoom: QuickWinDetail = {
  kind: 'spare-room',
  what: 'factories',
  productTypeId: COOLANT,
  factories: 1,
  source: 'network',
  routedFrom: [5],
  needsRemoval: false,
};
const WATER_ONLY: Colony = { id: 7, extractors: [[AQUEOUS, 9]], factories: [[WATER, 1]] };

function realEntries(colonies: readonly Colony[], priced = true) {
  const advice = buildPlanAdvice(adviceInput(colonies, priced));
  return colonies.map((colony) =>
    entryOf(colony, {
      advice: rowAdvice(
        advice.colonies.find((each) => each.planetId === colony.id),
        !priced
      ),
    })
  );
}

describe('the Tanoo account', () => {
  const entries = realEntries(TANOO);
  const view = viewOf(entries, { offers: factoryOffers(adviceInput(TANOO)) });

  it('puts the stopped colony first, then the one about to stop', () => {
    expect(view.groups[0].rows.map((row) => row.planetId)).toEqual([1, 3]);
    expect(view.badgeCount).toBe(2);
  });

  it('marks a dry factory red, and quiet only where the planet never pulls its raw', () => {
    const short: Colony = { ...TANOO_1, stops: 60, stored: [] };
    const routed = viewOf([short, TANOO_5].map((each) => entryOf({ ...each, routed: true })));
    const toneOf = (id: number, typeId: number) => {
      const { forecast } = rowOf(routed, id);
      if (forecast.kind !== 'lines') throw new Error('expected lines');
      return forecast.lines.find((line) => line.kind === 'factories' && line.typeId === typeId)
        ?.tone;
    };
    expect(toneOf(1, COOLANT)).toBe('danger');
    expect(toneOf(5, REACTIVE_METALS)).toBe('dim');
  });

  it('gives each extractor its own raw, heads and state', () => {
    const extractors = (id: number) => rowOf(view, id).facts.extractors;
    expect(extractors(5)).toMatchObject([
      { resourceTypeId: IONIC, stopped: false, soon: false },
      { stopped: false },
    ]);
    expect(extractors(1)).toMatchObject([{ resourceTypeId: AQUEOUS, stopped: true }]);
    expect(extractors(3).every(({ stopped, soon }) => !stopped && soon)).toBe(true);
    expect(extractors(1)[0].heads).toBeGreaterThan(0);
  });

  it('gives no minutes until the advice is in', () => {
    expect(viewOf(entries, { adviceState: 'pending' }).minutes).toBeNull();
  });

  it('lists every final product and leaves out factories that can never run', () => {
    expect(rowOf(view, 1)).toMatchObject({
      productTypeIds: [WATER, COOLANT],
      leadProductTypeId: COOLANT,
    });
    expect(rowOf(view, 5).productTypeIds).toEqual([ELECTROLYTES, OXYGEN]);
    expect(rowOf(view, 2).productTypeIds).toEqual([WATER]);
  });

  it('keeps a stopped colony stopped while its Electrolytes sit in storage, and prices the whole restart', () => {
    const row = rowOf(view, 1);
    expect(row.when).toEqual({ kind: 'stopped', atMs: NOW - 3 * HOUR_MS, tone: 'danger' });
    expect(entries[0].row.todayPerDay).toBe(0);
    const step = row.steps.find(({ part }) => part.kind === 'restart')!;
    const win = entries[0].row.quickWins.find(({ detail }) => detail.kind === 'restart')!;
    expect(win.gainPerDay).toBeGreaterThan(5 * 24 * 14_000 * 0.5);
    expect(step.worth).toEqual({ kind: 'adds', perDay: win.gainPerDay });
  });

  it('counts factories with no raw material as idle', () => {
    expect(rowOf(view, 6).steps.some(({ part }) => part.kind === 'remove-idle')).toBe(true);
    expect(rowOf(view, 5).idleFactories).toBeGreaterThanOrEqual(2);
  });

  it('supplies only the Coolant colony, from the one planet that makes Electrolytes', () => {
    expect(view.supply).toMatchObject({
      units: 960,
      multibuy: [{ name: 'Electrolytes', quantity: 960 }],
      copyBlocked: null,
    });
    expect(view.supply!.m3).toBeCloseTo(182.4);
    expect(view.supply!.rows).toHaveLength(1);
    expect(view.supply!.rows[0]).toMatchObject({
      hostPlanetId: 1,
      sourcePlanetIds: [5],
      typeId: ELECTROLYTES,
    });
  });

  it('still lists the work, without any ISK, when prices failed', () => {
    const failed = viewOf(realEntries(TANOO, false), {
      adviceState: 'prices-failed',
      offers: factoryOffers(adviceInput(TANOO, false)),
    });
    expect(failed.groups[0].rows.map((row) => row.planetId)).toEqual([1, 3]);
    expect(rowOf(failed, 1).todo.map((part) => part.kind)).toContain('restart');
    expect(failed.isk.todayPerDay).toBeNull();
    expect(failed.isk.withListedPerDay).toBeNull();
    for (const row of rowsOf(failed)) {
      expect(row.worth).toBeNull();
      expect(row.steps.every((step) => step.worth === null)).toBe(true);
    }
  });
});

describe('groups', () => {
  it('orders Running by when each colony stops, not by idle factories', () => {
    const view = viewOf([
      entryOf({
        ...WATER_ONLY,
        id: 1,
        stops: 60,
        factories: [
          [WATER, 1],
          [ELECTROLYTES, 2],
        ],
      }),
      entryOf({ ...WATER_ONLY, id: 2, stops: 40 }),
    ]);
    expect(view.groups[2].rows.map((row) => row.planetId)).toEqual([2, 1]);
  });

  it('lists own colonies before alts and counts them apart', () => {
    const stopped = { ...WATER_ONLY, stops: -3 };
    const view = viewOf([
      entryOf({ ...stopped, id: 1 }, { characterId: ORSA }),
      entryOf({ ...stopped, id: 2, stops: 5 }),
    ]);
    expect(view.groups[0].rows.map((row) => row.characterId)).toEqual([ME, ORSA]);
    expect(view.due).toEqual({ own: 1, alts: 1, altCharacters: 1 });
    expect(view.badgeCount).toBe(2);
    expect(view.minutes).toBe(4);
  });

  it('calls a colony due when storage fills before the haul', () => {
    const full: Colony = {
      ...WATER_ONLY,
      stored: [{ type_id: WATER, amount: 60_000 }],
      routed: true,
    };
    const view = viewOf([entryOf(full)]);
    const [row] = view.groups[0].rows;
    expect(row.when).toMatchObject({ kind: 'storage-full', tone: 'danger' });
    expect(row.todo.map((part) => part.kind)).toEqual(['storage']);
  });

  it('says a colony without detail is unmeasured and gives no next time', () => {
    const view = viewOf([entryOf(WATER_ONLY), entryOf({ id: 8 }, { detail: null })]);
    expect(rowOf(view, 8)).toMatchObject({
      group: 'running',
      measured: false,
      when: { kind: 'unmeasured' },
      forecast: { kind: 'none', reason: 'no-detail' },
    });
    expect(view.next).toBeNull();
    expect(view.nextBlockedBy).toBe('unmeasured');
  });

  it('gives the next due time when everything is measured', () => {
    const view = viewOf([
      entryOf({ ...WATER_ONLY, id: 1, stops: 60 }),
      entryOf({ ...WATER_ONLY, id: 2, stops: 40 }),
    ]);
    expect(view.next).toMatchObject({ planetId: 2, kind: 'restart', atMs: NOW + 40 * HOUR_MS });
  });
});

describe('steps', () => {
  it('gives an expiring colony a restart that keeps what it makes today', () => {
    const view = viewOf([entryOf({ ...WATER_ONLY, stops: 6 }, { advice: advised(7, [], 1_200) })]);
    const [row] = view.groups[0].rows;
    expect(row.steps[0].id).toBe(colonyTickId('1:7', `restart:${NOW + 6 * HOUR_MS}`));
    expect(row.worth).toEqual({ kind: 'keeps', perDay: 1_200 });
    expect(row.minutes).toBe(2);
  });

  it('counts one restart when an expiring extractor has also slowed', () => {
    const view = viewOf([
      entryOf({ ...WATER_ONLY, stops: 6 }, { advice: advised(7, [[restart('decayed'), 300]]) }),
    ]);
    const [row] = view.groups[0].rows;
    expect(row.steps).toHaveLength(1);
    expect(row.minutes).toBe(2);
    expect(row.worth).toEqual({ kind: 'adds', perDay: 300 });
  });

  it('merges an idle swap in the to-do line but ticks it in two steps', () => {
    const colony: Colony = { ...WATER_ONLY, extractors: [[AQUEOUS, 1]], factories: [[WATER, 3]] };
    const plain = entryOf(colony);
    const count = plain.row.idleFactories;
    expect(count).toBeGreaterThan(0);
    const view = viewOf([entryOf(colony, { advice: advised(7, [[idle(count, 5), 450]]) })]);
    const [row] = view.groups[1].rows;
    expect(row.todo).toEqual([{ kind: 'idle-swap', count, heads: 5, resourceTypeId: AQUEOUS }]);
    expect(row.steps.map((step) => step.part.kind)).toEqual(['remove-idle', 'add-heads']);
    expect(row.when.kind).toBe('any-time');
    expect(row.minutes).toBe(quickWin(7, idle(count, 5), 450).minutes);
  });

  it('keeps an idle factory in Running, and still shows it after Mark as expected', () => {
    const colony: Colony = {
      ...WATER_ONLY,
      factories: [
        [WATER, 1],
        [ELECTROLYTES, 2],
      ],
    };
    const before = viewOf([entryOf(colony)]).groups[2].rows[0];
    expect(before.steps).toMatchObject([{ optional: true, idleMark: 'markable' }]);
    expect(before.todo).toEqual([]);
    expect(before.minutes).toBe(0);
    const after = viewOf([entryOf(colony, { expectedIdle: 2 })]).groups[2].rows[0];
    expect(after.steps).toMatchObject([{ optional: true, idleMark: 'expected' }]);
  });

  it('totals only what is listed, and says what the total leaves out', () => {
    const view = viewOf([
      entryOf({ ...WATER_ONLY, id: 1 }, { advice: advised(1, [[coolantRoom, 200]], 1_000) }),
      entryOf({ ...WATER_ONLY, id: 2 }, { advice: advised(2, [[coolantRoom, null]], 500) }),
      entryOf({ id: 3 }, { detail: null }),
      entryOf({ ...WATER_ONLY, id: 4 }, { characterId: ORSA, advice: advised(4, [], 9_000) }),
    ]);
    expect(view.isk).toEqual({
      todayPerDay: 10_500,
      withListedPerDay: 10_700,
      excludes: { unknownColonies: 1, unpricedSteps: 1 },
    });
  });

  it("gives no total while the alts' figures are on their way", () => {
    const view = viewOf(
      [
        entryOf({ ...WATER_ONLY, id: 1 }, { advice: advised(1, [], 1_000) }),
        entryOf({ ...WATER_ONLY, id: 4 }, { characterId: ORSA }),
      ],
      { altsPending: true }
    );
    expect(view.isk.todayPerDay).toBeNull();
    expect(view.minutes).toBeNull();
  });
});

describe('the planned extra factory', () => {
  const id = plannedFactoryId(ME, 1, COOLANT, 1);
  const colonies = [
    entryOf({ ...TANOO_1, stops: 40 }, { advice: advised(1, [[coolantRoom, 178]]) }),
    entryOf(TANOO_5),
  ];

  it('binds the step to the shared choice, and the supply run follows it', () => {
    const before = viewOf(colonies);
    const step = rowOf(before, 1).steps.find(({ part }) => part.kind === 'add-factories')!;
    expect(step).toMatchObject({
      id,
      boundTo: 'planned',
      done: false,
      part: { existing: 1, count: 1, fromPlanetIds: [5] },
    });
    expect(before.supply!.units).toBe(960);

    const after = viewOf(colonies, { plannedIds: [id] });
    expect(rowOf(after, 1).steps.find((each) => each.id === id)!.done).toBe(true);
    expect(after.supply!.units).toBe(1_920);
    expect(after.supply!.planned).toEqual([
      { key: '1:1', productTypeId: COOLANT, count: 1, existing: 1 },
    ]);
  });

  it('is not ticked again once the factory is built', () => {
    const built = {
      ...TANOO_1,
      stops: 40,
      factories: TANOO_1.factories!.map(([typeId, count]): [number, number] => [
        typeId,
        typeId === COOLANT ? count + 1 : count,
      ]),
    };
    const view = viewOf(
      [entryOf(built, { advice: advised(1, [[coolantRoom, 178]]) }), entryOf(TANOO_5)],
      { plannedIds: [id] }
    );
    const step = rowOf(view, 1).steps.find(({ part }) => part.kind === 'add-factories')!;
    expect(step).toMatchObject({ done: false, part: { existing: 2, planned: false } });
  });

  it('shows the offer when prices failed', () => {
    const offer: FactoryOffer = {
      planetId: 1,
      productTypeId: COOLANT,
      existing: 1,
      factories: 1,
      gainPerDay: null,
      unitsPerDay: 120,
      inputs: [
        { typeId: ELECTROLYTES, unitsPerDay: 960, fromPlanetId: 5 },
        { typeId: WATER, unitsPerDay: 960, fromPlanetId: 1 },
      ],
    };
    const view = viewOf([entryOf({ ...TANOO_1, stops: 40 }), entryOf(TANOO_5)], {
      adviceState: 'prices-failed',
      offers: [offer],
    });
    expect(rowOf(view, 1).steps.find((step) => step.id === id)).toMatchObject({
      worth: null,
      part: { fromPlanetIds: [5] },
    });
  });
});

describe('the supply run', () => {
  it('names every planet that makes the input', () => {
    const view = viewOf([entryOf(TANOO_1), entryOf(TANOO_5), entryOf({ ...TANOO_5, id: 9 })]);
    expect(view.supply!.rows[0].sourcePlanetIds).toEqual([5, 9]);
  });

  it('follows the days, leaves out an unticked colony, and blocks copying when one is unread', () => {
    const colonies = [entryOf(TANOO_1), entryOf(TANOO_5)];
    expect(viewOf(colonies, { supplyDays: 3 }).supply!.units).toBe(2_880);
    expect(viewOf(colonies, { supplyExcluded: new Set(['1:1']) }).supply).toMatchObject({
      units: 0,
      copyBlocked: 'nothing',
    });
    const unread = viewOf([...colonies, entryOf({ id: 8 }, { detail: null })]);
    expect(unread.supply).toMatchObject({ copyBlocked: 'missing-detail' });
  });

  it('is absent when nothing is hauled in', () => {
    expect(viewOf([entryOf(WATER_ONLY)]).supply).toBeNull();
  });

  it('says when the stored input runs out', () => {
    const coolant: Colony = {
      ...TANOO_1,
      stops: 60,
      stored: [
        { type_id: ELECTROLYTES, amount: 400 },
        { type_id: WATER, amount: 4_000 },
      ],
      routed: true,
    };
    const view = viewOf([entryOf(coolant), entryOf(TANOO_5)]);
    const [line] = view.supply!.rows;
    expect(line.runsOutAtMs).toBe(OPENED + 10 * HOUR_MS);
    expect(view.next).toMatchObject({ kind: 'inputs', atMs: line.runsOutAtMs });
    expect(rowOf(view, 1).forecast.kind).toBe('lines');
  });
});

describe('ticks', () => {
  it('marks a ticked step done and never carries a restart tick into the next cycle', () => {
    const tick = colonyTickId('1:7', `restart:${NOW + 6 * HOUR_MS}`);
    const now = viewOf([entryOf({ ...WATER_ONLY, stops: 6 })], { tickedIds: [tick] });
    expect(rowsOf(now)[0].steps[0].done).toBe(true);
    const later = viewOf([entryOf({ ...WATER_ONLY, stops: 5 })], { tickedIds: [tick] });
    expect(rowsOf(later)[0].steps[0].done).toBe(false);
    expect(pruneColonyTicks([tick], later, new Set(['1:7']))).toEqual([]);
  });

  it('prunes only colonies whose advice is settled, and never another page’s ticks', () => {
    const view = viewOf([entryOf(WATER_ONLY)]);
    const ticks = [colonyTickId('1:7', 'idle'), colonyTickId('2:7', 'idle'), '7:rebuild:place'];
    expect(pruneColonyTicks(ticks, view, new Set())).toEqual(ticks);
    expect(pruneColonyTicks(ticks, view, new Set(['1:7']))).toEqual(ticks.slice(1));
  });
});
