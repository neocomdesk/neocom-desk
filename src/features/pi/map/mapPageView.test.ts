import { describe, expect, it } from 'vitest';
import type { CharacterPlanet, CharacterPlanetDetail, PlanetPin } from '@/esi/endpoints';
import type { PlanetType } from '@/engine/pi/goalTypes';
import type { RecipeRow } from '@/engine/pi/planRecipes';
import { HOUR_MS } from '@/lib/age';
import { colonyScope } from '../colonyOwners';
import type { ChainEstimateView } from '../chainEstimateModel';
import type { FactoryOffer } from '../plannedFactory';
import { offerId } from '../plannedFactory';
import { buildMapGraph } from './mapModel';
import { pi } from './mapFixtures.testutil';
import {
  defaultMapFilter,
  figureTypes,
  goalShortfall,
  offerChoices,
  layoutChain,
  mapFigure,
  mapOwnership,
  mapPageColonies,
  mapProductList,
  productChain,
  productRecipe,
  usedToMake,
  chainTypeIds,
  wholeMap,
  whereMade,
  CHAIN_COLUMN_STEP,
  CHAIN_NODE_WIDTH,
  CHAIN_ROW_STEP,
  type ChainTreeNode,
  type MapFigureSource,
} from './mapPageView';

const graph = buildMapGraph(pi);
const NOW = Date.parse('2026-10-01T00:00:00Z');

const idOf = (name: string) => [...graph.byId.values()].find((p) => p.name === name)!.typeId;
const COOLANT = idOf('Coolant');
const WATER = idOf('Water');
const ELECTROLYTES = idOf('Electrolytes');
const AQUEOUS = idOf('Aqueous Liquids');
const IONIC = idOf('Ionic Solutions');
const WATER_USER = [...graph.byId.values()].find(
  (p) => p.tier === 2 && p.typeId !== COOLANT && p.inputs.includes(WATER)
)!.typeId;
const nameOf = (id: number) => graph.byId.get(id)!.name;
const schematicId = (typeId: number) => pi.schematics[String(typeId)].schematicId;

const STORM = 1;
const GAS = 2;

const extractor = (pinId: number, product: number, hoursLeft: number): PlanetPin => ({
  pin_id: pinId,
  type_id: 2848,
  latitude: 0,
  longitude: 0,
  install_time: new Date(NOW - 2 * HOUR_MS).toISOString(),
  expiry_time: new Date(NOW + hoursLeft * HOUR_MS).toISOString(),
  extractor_details: {
    heads: [{ head_id: 0, latitude: 0, longitude: 0 }],
    product_type_id: product,
    qty_per_cycle: 6_000,
    cycle_time: 3600,
  },
});

const factory = (pinId: number, typeId: number): PlanetPin => ({
  pin_id: pinId,
  type_id: 2474,
  latitude: 0,
  longitude: 0,
  schematic_id: schematicId(typeId),
});

const planet = (planetId: number, type: PlanetType): CharacterPlanet => ({
  solar_system_id: 30000142,
  planet_id: planetId,
  planet_type: type,
  owner_id: 1,
  last_update: '2026-09-30T00:00:00Z',
  upgrade_level: 4,
  num_pins: 4,
});

const detail = (pins: PlanetPin[]): CharacterPlanetDetail => ({ pins, links: [], routes: [] });

const colonies = mapPageColonies({
  pi,
  nowMs: NOW,
  colonies: [planet(STORM, 'storm'), planet(GAS, 'gas'), planet(3, 'lava')],
  details: new Map([
    [
      STORM,
      detail([
        extractor(1, AQUEOUS, -5),
        factory(2, WATER),
        factory(3, COOLANT),
        extractor(6, idOf('Noble Gas'), 40),
      ]),
    ],
    [GAS, detail([extractor(4, IONIC, 40), factory(5, ELECTROLYTES)])],
  ]),
  planetRadiusKm: new Map(),
});
const own = mapOwnership(colonies, pi, NOW);
const nothing = mapOwnership([], pi, NOW);

const row = (
  typeId: number,
  planetType: PlanetType,
  iskPerDay: number,
  needsCcLevel?: number
): RecipeRow => ({
  typeId,
  name: nameOf(typeId),
  tier: graph.byId.get(typeId)!.tier as 1 | 2,
  planetType,
  iskPerDay,
  m3PerDay: 1,
  ...(needsCcLevel ? { needsCcLevel } : {}),
});

const chain = (typeId: number, iskPerDay: number) => ({ typeId, iskPerDay }) as ChainEstimateView;

const source = (over: Partial<MapFigureSource> = {}): MapFigureSource => ({
  graph,
  recipeRows: [row(WATER, 'storm', 100), row(WATER, 'ice', 900), row(ELECTROLYTES, 'gas', 300)],
  unpriced: [],
  chainOf: () => undefined,
  pricesFailed: false,
  ...over,
});

const find = (node: ChainTreeNode, typeId: number): ChainTreeNode | undefined =>
  node.typeId === typeId ? node : node.children.map((child) => find(child, typeId)).find(Boolean);

describe('mapOwnership', () => {
  it('lists extracted and made types by planet, and marks unmeasured colonies', () => {
    expect(own.makersOf(COOLANT)).toEqual([STORM]);
    expect(own.makersOf(IONIC)).toEqual([GAS]);
    expect(own.unknownPlanetIds).toEqual([3]);
    expect([...own.types].sort()).toEqual(['gas', 'lava', 'storm']);
    expect(own.any).toBe(true);
  });

  it('leaves out a factory whose raw material the planet never pulls', () => {
    const starved = mapOwnership(
      mapPageColonies({
        pi,
        nowMs: NOW,
        colonies: [planet(STORM, 'storm')],
        details: new Map([
          [STORM, detail([extractor(1, AQUEOUS, 40), factory(2, WATER), factory(3, ELECTROLYTES)])],
        ]),
        planetRadiusKm: new Map(),
      }),
      pi,
      NOW
    );
    expect(starved.makersOf(WATER)).toEqual([STORM]);
    expect(starved.makersOf(ELECTROLYTES)).toEqual([]);
    expect(starved.producedPerDay(ELECTROLYTES, [STORM])).toBe(0);
  });

  it('marks a stopped raw and its P1 on that planet, not what is made further on', () => {
    expect(own.stoppedOn(AQUEOUS)).toEqual([STORM]);
    expect(own.stoppedOn(WATER)).toEqual([STORM]);
    expect(own.stoppedOn(COOLANT)).toEqual([]);
    expect(own.stoppedOn(ELECTROLYTES)).toEqual([]);
  });
});

describe('a colony with every extractor stopped', () => {
  const idle = mapOwnership(
    mapPageColonies({
      pi,
      nowMs: NOW,
      colonies: [planet(STORM, 'storm')],
      details: new Map([
        [STORM, detail([extractor(1, AQUEOUS, -5), factory(2, WATER), factory(3, COOLANT)])],
      ]),
      planetRadiusKm: new Map(),
    }),
    pi,
    NOW
  );

  it('makes nothing, and says so as the reason', () => {
    const goals = [{ typeId: COOLANT, unitsPerDay: 240 }];
    const tree = productChain({ typeId: COOLANT, pi, graph, ownership: idle, goals });
    expect(find(tree, COOLANT)!.supply!.have).toBe(0);
    expect(find(tree, WATER)!.supply!.have).toBe(0);
    expect(
      goalShortfall({
        typeId: COOLANT,
        pi,
        goals,
        ownership: idle,
        offers: [],
        scope: colonyScope(undefined, 9),
        plannedIds: [],
      })
    ).toMatchObject({
      made: 0,
      short: 240,
      stoppedPlanetIds: [STORM],
      reason: { kind: 'stopped' },
    });
  });
});

describe('mapFigure', () => {
  const mine = new Set<PlanetType>(['storm', 'gas']);

  it('takes the best figure among the usable planet types only', () => {
    expect(mapFigure(WATER, mine, source())).toEqual({ kind: 'one-planet', iskPerDay: 100 });
  });

  it('prefers a layout that needs no Command Center upgrade', () => {
    const recipeRows = [row(WATER, 'storm', 100), row(WATER, 'gas', 500, 5)];
    expect(mapFigure(WATER, mine, source({ recipeRows }))).toEqual({
      kind: 'one-planet',
      iskPerDay: 100,
    });
  });

  it('gives the reason when there is none', () => {
    expect(mapFigure(WATER, mine, source({ pricesFailed: true }))).toEqual({ kind: 'unpriced' });
    expect(mapFigure(COOLANT, new Set(['lava']), source())).toEqual({ kind: 'several-planets' });
    expect(mapFigure(COOLANT, mine, source({ unpriced: [COOLANT] }))).toEqual({
      kind: 'unpriced',
    });
    expect(mapFigure(COOLANT, mine, source())).toEqual({ kind: 'no-fit' });
    expect(mapFigure(AQUEOUS, mine, source())).toEqual({ kind: 'raw' });
  });

  it('shows a P3 estimate, pending, or several planets', () => {
    const p3 = graph.tiers[3][0].typeId;
    expect(mapFigure(p3, mine, source())).toEqual({ kind: 'pending' });
    expect(mapFigure(p3, mine, source({ chainOf: () => null }))).toEqual({
      kind: 'several-planets',
    });
    expect(mapFigure(p3, mine, source({ chainOf: (id) => chain(id, 7) }))).toEqual({
      kind: 'estimate',
      iskPerDay: 7,
    });
  });
});

describe('mapProductList', () => {
  const list = (filter: Parameters<typeof mapProductList>[0]['filter'], query = '') =>
    mapProductList({ ownership: own, filter, query, nameOf, ...source() });

  it('groups P2 first, then P1, P3, P4, by figure then name', () => {
    const groups = list('any');
    expect(groups.map((g) => g.tier)).toEqual([2, 1, 3, 4]);
    expect(groups[1].rows.slice(0, 2).map((r) => r.typeId)).toEqual([WATER, ELECTROLYTES]);
    const rest = groups[1].rows.slice(2).map((r) => nameOf(r.typeId));
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)));
  });

  it('marks made and stopped', () => {
    const water = list('mine')
      .flatMap((g) => g.rows)
      .find((r) => r.typeId === WATER)!;
    expect(water.makerPlanetIds).toEqual([STORM]);
    expect(water.stopped).toBe(true);
  });

  it('marks a raw only on a colony that sells it raw', () => {
    expect(own.makersOf(AQUEOUS)).toEqual([STORM]);
    expect(own.sellersOf(AQUEOUS)).toEqual([]);
  });

  it('filters by what is made now, one planet type and search', () => {
    expect(list('now').flatMap((g) => g.rows.map((r) => r.typeId))).toEqual([
      COOLANT,
      ELECTROLYTES,
      WATER,
    ]);
    const gas = list('gas').flatMap((g) => g.rows.map((r) => r.typeId));
    expect(gas).toContain(ELECTROLYTES);
    expect(gas).not.toContain(idOf('Biofuels'));
    expect(list('any', ' coola ').flatMap((g) => g.rows.map((r) => r.typeId))).toEqual([COOLANT]);
  });

  it('defaults to everything with no colonies', () => {
    expect(defaultMapFilter(own)).toBe('mine');
    expect(defaultMapFilter(nothing)).toBe('any');
  });
});

describe('productChain', () => {
  const tree = productChain({
    typeId: COOLANT,
    pi,
    graph,
    ownership: own,
    goals: [{ typeId: COOLANT, unitsPerDay: 240 }],
  });

  it('draws inputs as a tree with their makers and stopped state', () => {
    expect(tree.children.map((c) => c.typeId)).toEqual(
      pi.schematics[String(COOLANT)].inputs.map((i) => i.typeID)
    );
    expect(find(tree, WATER)!.stoppedPlanetIds).toEqual([STORM]);
    expect(find(tree, AQUEOUS)!.planetIds).toEqual([STORM]);
  });

  it('sets have against need through the schematics', () => {
    expect(find(tree, COOLANT)!.supply!.need).toBe(240);
    expect(find(tree, COOLANT)!.supply!.have).toBe(120);
    expect(find(tree, ELECTROLYTES)!.supply!.need).toBe(1920);
    expect(find(tree, ELECTROLYTES)!.supply!.have).toBeGreaterThan(0);
    expect(find(tree, AQUEOUS)!.supply).toBeNull();
  });

  it('prices the header from the listed filter, and from owned planets when it is not listed', () => {
    const felsic = graph.planetTypes.filter((type) => !own.types.has(type));
    expect(figureTypes(COOLANT, 'any', graph, own)).toEqual(new Set(graph.planetTypes));
    expect(figureTypes(COOLANT, 'mine', graph, own)).toBe(own.types);
    expect(figureTypes(COOLANT, felsic[0], graph, mapOwnership([], pi, NOW))).toEqual(
      new Set(graph.planetTypes)
    );
  });

  it('shows the supplier on the consuming planet before the others', () => {
    const spread = mapOwnership(
      mapPageColonies({
        pi,
        nowMs: NOW,
        colonies: [planet(STORM, 'storm'), planet(GAS, 'gas')],
        details: new Map([
          [STORM, detail([extractor(1, AQUEOUS, -5), factory(2, WATER), factory(3, COOLANT)])],
          [GAS, detail([extractor(4, AQUEOUS, 40), factory(5, WATER)])],
        ]),
        planetRadiusKm: new Map(),
      }),
      pi,
      NOW
    );
    const goals = [{ typeId: COOLANT, unitsPerDay: 240 }];
    const coolant = productChain({ typeId: COOLANT, pi, graph, ownership: spread, goals });
    expect(find(coolant, WATER)).toMatchObject({
      planetIds: [STORM],
      stoppedPlanetIds: [STORM],
      supply: { have: 0, need: 1920 },
    });
    const other = productChain({
      typeId: COOLANT,
      pi,
      graph,
      ownership: spread,
      goals: [...goals, { typeId: WATER_USER, unitsPerDay: 240 }],
    });
    expect(find(other, WATER)!.supply!.need).toBe(1920);
    const water = productChain({ typeId: WATER, pi, graph, ownership: spread, goals });
    expect(water.planetIds).toEqual([STORM, GAS]);
    expect(water.supply!.have).toBeGreaterThan(0);
  });

  it('shows no have or need for a product no goal needs', () => {
    const plain = productChain({ typeId: COOLANT, pi, graph, ownership: own, goals: [] });
    expect(find(plain, ELECTROLYTES)!.supply).toBeNull();
  });

  it('says where a raw can come from', () => {
    expect(find(tree, IONIC)!.source).toEqual({ types: ['gas', 'storm'], missing: false });
    const bare = productChain({ typeId: WATER, pi, graph, ownership: nothing, goals: [] });
    expect(bare.children[0].source!.missing).toBe(false);
    expect(bare.children[0].source!.types.length).toBeGreaterThan(1);
  });
});

describe('layoutChain', () => {
  it('places each node by tier and centres a parent on its inputs', () => {
    const tree = productChain({ typeId: COOLANT, pi, graph, ownership: own, goals: [] });
    const layout = layoutChain(tree);
    const root = layout.nodes.find((n) => n.node.key === tree.key)!;
    expect(root.column).toBe(2);
    expect(root.x).toBe(2 * CHAIN_COLUMN_STEP);
    expect(root.y).toBe(CHAIN_ROW_STEP / 2);
    expect(layout.height).toBe(2 * CHAIN_ROW_STEP);
    expect(layout.width).toBe(2 * CHAIN_COLUMN_STEP + CHAIN_NODE_WIDTH);
    expect(layout.wires).toHaveLength(4);
  });
});

const offer: FactoryOffer = {
  planetId: STORM,
  productTypeId: COOLANT,
  existing: 1,
  factories: 1,
  gainPerDay: 10,
  unitsPerDay: 120,
  inputs: [
    { typeId: WATER, unitsPerDay: 960, fromPlanetId: STORM },
    { typeId: ELECTROLYTES, unitsPerDay: 960, fromPlanetId: GAS },
  ],
};
const PLANNED = [offerId(colonyScope(undefined, 9), offer)];

describe('a planned factory on the map', () => {
  const goals = [{ typeId: COOLANT, unitsPerDay: 240 }];
  const coolantHave = (over: Partial<Parameters<typeof productChain>[0]> = {}) =>
    find(
      productChain({
        typeId: COOLANT,
        pi,
        graph,
        ownership: own,
        goals,
        planned: [offer],
        ...over,
      }),
      COOLANT
    )!.supply!.have;

  it('counts in what the product has, for a goal and for an input of one', () => {
    expect(coolantHave({ planned: [] })).toBeCloseTo(120, 6);
    expect(coolantHave()).toBeCloseTo(240, 6);
    const parent = [...graph.byId.values()].find((p) => p.inputs.includes(COOLANT))!.typeId;
    const inputOf = { typeId: parent, goals: [{ typeId: parent, unitsPerDay: 10 }] };
    expect(coolantHave(inputOf)).toBeCloseTo(240, 6);
  });

  it('counts on a planet that does not make the product yet', () => {
    const parent = [...graph.byId.values()].find((p) => p.inputs.includes(COOLANT))!.typeId;
    const inputOf = { typeId: parent, goals: [{ typeId: parent, unitsPerDay: 10 }] };
    const planned = [{ ...offer, planetId: GAS, existing: 0 }];
    expect(coolantHave({ ...inputOf, planned })).toBeCloseTo(240, 6);
  });

  it('waits while a planet it needs is stopped', () => {
    const ownership = { ...own, stoppedPlanets: new Set([GAS]) };
    expect(coolantHave({ ownership })).toBeCloseTo(120, 6);
    expect(
      goalShortfall({
        typeId: COOLANT,
        goals,
        pi,
        ownership,
        offers: [offer],
        scope: colonyScope(undefined, 9),
        plannedIds: PLANNED,
      })
    ).toMatchObject({
      short: 120,
      planned: 0,
      stoppedPlanetIds: [STORM, GAS],
      reason: { kind: 'stopped' },
    });
  });
});

describe('offerChoices', () => {
  const choices = (perDay: number, plannedIds: string[] = [], offers = [offer]) =>
    offerChoices({
      typeId: COOLANT,
      goals: [{ typeId: COOLANT, unitsPerDay: perDay }],
      ownership: own,
      offers,
      scope: colonyScope(undefined, 9),
      plannedIds,
    });

  it('offers a factory while the goal is short, whole', () => {
    expect(choices(180)).toEqual([{ id: PLANNED[0], offer, planned: false, second: true }]);
    expect(choices(100)).toEqual([]);
  });

  it('keeps a planned one, and offers no other once it covers the goal', () => {
    const other = { ...offer, planetId: GAS };
    expect(choices(240, PLANNED, [other, offer]).map((each) => each.offer.planetId)).toEqual([
      STORM,
    ]);
    expect(choices(400, PLANNED, [other, offer])).toHaveLength(2);
    expect(choices(100, PLANNED)).toHaveLength(1);
  });
});

describe('goalShortfall', () => {
  const short = (over: Partial<Parameters<typeof goalShortfall>[0]> = {}) =>
    goalShortfall({
      typeId: COOLANT,
      goals: [{ typeId: COOLANT, unitsPerDay: 240 }],
      ownership: own,
      offers: [offer],
      scope: colonyScope(undefined, 9),
      plannedIds: [],
      pi,
      ...over,
    });

  it('offers the extra factory', () => {
    expect(short()).toMatchObject({
      goal: 240,
      made: 120,
      short: 120,
      stoppedPlanetIds: [STORM],
      reason: { kind: 'add-factory', planetId: STORM, factories: 1, unitsPerDay: 120 },
    });
  });

  it('counts a planned factory, and says there is no room for another', () => {
    const plannedIds = PLANNED;
    expect(short({ plannedIds })).toBeNull();
    expect(short({ plannedIds, goals: [{ typeId: COOLANT, unitsPerDay: 400 }] })).toMatchObject({
      short: 160,
      planned: 120,
      reason: { kind: 'no-room', planetId: STORM },
    });
  });

  it('quotes the whole offer when the goal needs only part of it', () => {
    expect(short({ goals: [{ typeId: COOLANT, unitsPerDay: 180 }] })!.reason).toMatchObject({
      unitsPerDay: 120,
    });
  });

  it('ignores float residue', () => {
    expect(short({ goals: [{ typeId: COOLANT, unitsPerDay: 120 + 1e-9 }] })).toBeNull();
  });

  it('has no line without a goal, and no offer without room', () => {
    expect(short({ goals: [] })).toBeNull();
    expect(short({ offers: [] })!.reason).toEqual({ kind: 'none' });
  });
});

describe('productRecipe', () => {
  it('gives quantities and cycle time', () => {
    expect(productRecipe(COOLANT, pi)).toEqual({
      inputs: pi.schematics[String(COOLANT)].inputs.map((i) => ({
        typeId: i.typeID,
        quantity: i.quantity,
      })),
      quantity: 5,
      cycleMinutes: 60,
    });
    expect(productRecipe(AQUEOUS, pi)).toBeNull();
  });
});

describe('whereMade', () => {
  const where = (typeId: number, ownership = own) => whereMade({ typeId, pi, graph, ownership });

  it('says where it is made now, and where an imported input comes from', () => {
    expect(where(COOLANT)).toEqual({
      kind: 'made',
      planetIds: [STORM],
      imports: [{ typeId: ELECTROLYTES, planetIds: [GAS] }],
    });
  });

  it('names one-planet types with no colonies', () => {
    expect(where(WATER, nothing)).toMatchObject({ kind: 'one-planet-types' });
    expect(where(graph.tiers[4][0].typeId, nothing)).toEqual({ kind: 'several-planets' });
  });

  it('offers a planet you have, or what is missing', () => {
    expect(where(idOf('Oxygen'))).toEqual({
      kind: 'could-use',
      planetIds: [STORM, GAS],
      any: false,
    });
    const p4 = where(graph.tiers[4][0].typeId);
    expect(['several-missing', 'several-covered', 'no-factory-host']).toContain(p4.kind);
  });
});

describe('usedToMake and wholeMap', () => {
  it('reverses the schematics', () => {
    expect(usedToMake(WATER, graph, nameOf)).toContain(COOLANT);
    expect(usedToMake(graph.tiers[4][0].typeId, graph, nameOf)).toEqual([]);
  });

  it('walks a chain down to its raws', () => {
    expect(chainTypeIds(COOLANT, graph)).toEqual(
      new Set([COOLANT, WATER, ELECTROLYTES, AQUEOUS, IONIC])
    );
    expect(chainTypeIds(AQUEOUS, graph)).toEqual(new Set([AQUEOUS]));
  });

  it('gives five columns with dimming and made marks', () => {
    const columns = wholeMap({ ownership: own, nameOf, ...source() });
    expect(columns.map((c) => c.tier)).toEqual([0, 1, 2, 3, 4]);
    const cells = new Map(columns.flatMap((c) => c.rows).map((r) => [r.typeId, r]));
    expect(cells.get(AQUEOUS)).toMatchObject({ selectable: false, dimmed: false });
    expect(cells.get(WATER)).toMatchObject({ makerPlanetIds: [STORM] });
    const bare = wholeMap({ ownership: nothing, nameOf, ...source() });
    expect(bare.flatMap((c) => c.rows).some((r) => r.dimmed)).toBe(false);
  });

  it('stays in name order while a figure is still pricing', () => {
    const pending = { ...source(), chainOf: () => undefined };
    const [, , , p3] = wholeMap({ ...pending, ownership: own, nameOf });
    const shown = p3.rows.map((row) => nameOf(row.typeId));
    expect(shown).toEqual([...shown].sort((a, b) => a.localeCompare(b)));
  });

  it('lists the raws in type id order', () => {
    const [raw] = wholeMap({ ...source(), ownership: own, nameOf });
    const ids = raw.rows.map((r) => r.typeId);
    expect(ids).toEqual([...ids].sort((x, y) => x - y));
  });
});
