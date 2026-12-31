import type { PlanetType, Goal } from '@/engine/pi/goalTypes';
import type { CharacterPlanet, CharacterPlanetDetail } from '@/esi/endpoints';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import type { RecipeRow } from '@/engine/pi/planRecipes';
import type { PiData } from '@/sde/types';
import { colonyFactoryBalance, colonyOutputPerHour } from '../factoryBalanceModel';
import { meetsGoal } from '../goalMet';
import type { PlannerSnapshot } from '../goalPlannerModel';
import {
  haltedTypes,
  madePerDay,
  ownSupply,
  perDay,
  stoppedRaws,
  supplyColony,
  type SupplyColony,
} from '../ownSupply';
import type { ColonyScope } from '../colonyOwners';
import { withWorkingFactories } from '../feedableColony';
import { offerId, plannedOffers, waitingOn, type FactoryOffer } from '../plannedFactory';
import { hostsOf, rawInputsOf } from '../productPlanets';
import { currentProductTypeIds } from '../stopTierModel';
import { allExtractionStopped, builtAdvice, type BuiltColonyAdvice } from '../systemPlanetModel';
import type { ChainEstimateOf } from '../useChainEstimates';
import { canMake, type MapGraph, type MapTier } from './mapModel';

const LIST_TIERS: readonly MapTier[] = [2, 1, 3, 4];
const MAP_TIERS: readonly MapTier[] = [0, 1, 2, 3, 4];
const MOST_PLANETS_NAMED = 3;
const UNITS_EPSILON = 1e-6;

export interface MapPageColony {
  planetId: number;
  systemId: number;
  planetType: PlanetType;
  supply: SupplyColony | null;
}

export function mapPageColonies(
  snapshot: Pick<PlannerSnapshot, 'pi' | 'nowMs' | 'colonies' | 'details' | 'planetRadiusKm'>
): MapPageColony[] {
  const { pi, nowMs, planetRadiusKm } = snapshot;
  return snapshot.colonies.map((planet) => {
    const { planet_id: planetId, solar_system_id: systemId } = planet;
    const detail = snapshot.details.get(planetId);
    const radiusKm = planetRadiusKm.get(planetId) ?? null;
    return {
      planetId,
      systemId,
      planetType: planet.planet_type as PlanetType,
      supply: detail
        ? supplyColony(
            { planetId, systemId, advice: builtAdvice(planet, detail, pi, radiusKm, nowMs) },
            detail,
            pi
          )
        : null,
    };
  });
}

export interface MapOwnership {
  any: boolean;
  types: ReadonlySet<PlanetType>;
  colonies: readonly { planetId: number; planetType: PlanetType }[];
  unknownPlanetIds: number[];
  stoppedPlanets: ReadonlySet<number>;
  makersOf: (typeId: number) => number[];
  sellersOf: (typeId: number) => number[];
  stoppedOn: (typeId: number) => number[];
  producedPerDay: (typeId: number, planetIds: readonly number[]) => number;
  saleablePerDay: (typeId: number) => number;
  restartedPerDay: (typeId: number) => number;
}

export function soldTypes(built: BuiltColonyAdvice, pi: PiData, nowMs: number): Set<number> {
  const products = currentProductTypeIds(built, pi);
  return new Set(
    products.length > 0
      ? products
      : [...built.extractedPerHour.map((line) => line.typeId), ...stoppedRaws(built, nowMs)]
  );
}

export function colonySoldTypes(
  planet: CharacterPlanet,
  detail: CharacterPlanetDetail,
  pi: PiData,
  nowMs: number
): Set<number> {
  const built = builtAdvice(planet, detail, pi, null, nowMs);
  return soldTypes(withWorkingFactories(built, detail.pins, pi), pi, nowMs);
}

export function mapOwnership(
  colonies: readonly MapPageColony[],
  pi: PiData,
  nowMs: number
): MapOwnership {
  const makers = new Map<number, number[]>();
  const sellers = new Map<number, number[]>();
  const stopped = new Map<number, number[]>();
  const produced = new Map<string, number>();
  const push = (map: Map<number, number[]>, typeId: number, planetId: number) =>
    map.set(typeId, [...(map.get(typeId) ?? []), planetId]);

  const supply = colonies.flatMap((colony) => colony.supply ?? []);
  for (const { planetId, advice: built } of supply) {
    const idle = stoppedRaws(built, nowMs);
    const products = currentProductTypeIds(built, pi);
    const extracted = built.extractedPerHour.map((line) => line.typeId);
    for (const typeId of new Set([...extracted, ...idle, ...products])) {
      push(makers, typeId, planetId);
    }
    for (const typeId of soldTypes(built, pi, nowMs)) push(sellers, typeId, planetId);
    const halted = haltedTypes(built, pi, nowMs);
    for (const typeId of halted) push(stopped, typeId, planetId);
    const made = (typeId: number, perHour: number) =>
      produced.set(
        `${planetId}:${typeId}`,
        (produced.get(`${planetId}:${typeId}`) ?? 0) + perHour * HOURS_PER_DAY
      );
    for (const line of built.extractedPerHour) made(line.typeId, line.unitsPerHour);
    const output = allExtractionStopped(built)
      ? []
      : colonyOutputPerHour(colonyFactoryBalance(built, pi), pi);
    for (const [typeId, perHour] of output) {
      if (!halted.has(typeId)) made(typeId, perHour);
    }
  }
  const saleable = perDay(ownSupply(supply, 'today', pi, nowMs).left);
  const restarted = perDay(ownSupply(supply, 'restarted', pi, nowMs).left);

  return {
    any: colonies.length > 0,
    types: new Set(colonies.map((colony) => colony.planetType)),
    colonies: colonies.map(({ planetId, planetType }) => ({ planetId, planetType })),
    unknownPlanetIds: colonies.filter((c) => !c.supply).map((c) => c.planetId),
    stoppedPlanets: new Set(
      supply.flatMap((each) => (allExtractionStopped(each.advice) ? [each.planetId] : []))
    ),
    makersOf: (typeId) => makers.get(typeId) ?? [],
    sellersOf: (typeId) => sellers.get(typeId) ?? [],
    stoppedOn: (typeId) => stopped.get(typeId) ?? [],
    producedPerDay: (typeId, planetIds) =>
      planetIds.reduce((sum, id) => sum + (produced.get(`${id}:${typeId}`) ?? 0), 0),
    saleablePerDay: (typeId) => madePerDay(saleable, typeId),
    restartedPerDay: (typeId) => madePerDay(restarted, typeId),
  };
}

export type MapFigure =
  | { kind: 'one-planet'; iskPerDay: number }
  | { kind: 'estimate'; iskPerDay: number }
  | { kind: 'pending' }
  | { kind: 'unpriced' }
  | { kind: 'several-planets' }
  | { kind: 'no-fit' }
  | { kind: 'raw' };

export interface MapFigureSource {
  graph: MapGraph;
  recipeRows: readonly RecipeRow[];
  unpriced: readonly number[];
  chainOf: ChainEstimateOf;
  pricesFailed: boolean;
}

function hostsAlone(graph: MapGraph, typeId: number, type: PlanetType): boolean {
  const product = graph.byId.get(typeId)!;
  return product.hosts.includes(type) && canMake(graph, typeId, new Set([type]));
}

export function figureTypes(
  typeId: number,
  filter: MapFilter,
  graph: MapGraph,
  ownership: MapOwnership
): ReadonlySet<PlanetType> {
  const listed = usableTypes(filter, graph, ownership);
  if (canMake(graph, typeId, listed)) return listed;
  return ownership.any ? ownership.types : new Set(graph.planetTypes);
}

export function mapFigure(
  typeId: number,
  usable: ReadonlySet<PlanetType>,
  source: MapFigureSource
): MapFigure {
  const { graph, recipeRows, unpriced, chainOf, pricesFailed } = source;
  const tier = graph.byId.get(typeId)!.tier;
  if (tier === 0) return { kind: 'raw' };
  if (pricesFailed) return { kind: 'unpriced' };
  if (tier > 2) {
    const estimate = chainOf(typeId);
    if (estimate === undefined) return { kind: 'pending' };
    return estimate === null
      ? { kind: 'several-planets' }
      : { kind: 'estimate', iskPerDay: estimate.iskPerDay };
  }
  const hosts = [...usable].filter((type) => hostsAlone(graph, typeId, type));
  if (hosts.length === 0) return { kind: 'several-planets' };
  const [best] = recipeRows
    .filter((r) => r.typeId === typeId && hosts.includes(r.planetType) && r.iskPerDay > 0)
    .sort((a, b) => (a.needsCcLevel ?? 0) - (b.needsCcLevel ?? 0) || b.iskPerDay - a.iskPerDay);
  if (best) return { kind: 'one-planet', iskPerDay: best.iskPerDay };
  return unpriced.includes(typeId) ? { kind: 'unpriced' } : { kind: 'no-fit' };
}

export type MapFilter = 'mine' | 'now' | 'any' | PlanetType;

export function defaultMapFilter(ownership: MapOwnership): MapFilter {
  return ownership.any ? 'mine' : 'any';
}

function usableTypes(
  filter: MapFilter,
  graph: MapGraph,
  ownership: MapOwnership
): ReadonlySet<PlanetType> {
  if (filter === 'any') return new Set(graph.planetTypes);
  if (filter === 'mine' || filter === 'now') return ownership.types;
  return new Set([filter]);
}

export interface MapListRow {
  typeId: number;
  figure: MapFigure;
  makerPlanetIds: number[];
  stopped: boolean;
}

type NameOf = (typeId: number) => string;

const valueOf = (figure: MapFigure): number =>
  figure.kind === 'one-planet' || figure.kind === 'estimate' ? figure.iskPerDay : -1;

const byFigureThenName =
  (nameOf: NameOf) =>
  (a: MapListRow, b: MapListRow): number =>
    valueOf(b.figure) - valueOf(a.figure) || nameOf(a.typeId).localeCompare(nameOf(b.typeId));

function inOrder(rows: readonly MapListRow[], nameOf: NameOf): MapListRow[] {
  const pricing = rows.some((row) => row.figure.kind === 'pending');
  return [...rows].sort(
    pricing ? (a, b) => nameOf(a.typeId).localeCompare(nameOf(b.typeId)) : byFigureThenName(nameOf)
  );
}

function listRow(
  typeId: number,
  usable: ReadonlySet<PlanetType>,
  ownership: MapOwnership,
  source: MapFigureSource
): MapListRow {
  const makerPlanetIds = ownership.sellersOf(typeId);
  const idle = ownership.stoppedOn(typeId);
  return {
    typeId,
    figure: mapFigure(typeId, usable, source),
    makerPlanetIds,
    stopped: makerPlanetIds.length > 0 && makerPlanetIds.every((id) => idle.includes(id)),
  };
}

export interface MapListGroup {
  tier: MapTier;
  rows: MapListRow[];
}

export function mapProductList(
  input: MapFigureSource & {
    ownership: MapOwnership;
    filter: MapFilter;
    query: string;
    nameOf: NameOf;
  }
): MapListGroup[] {
  const { graph, ownership, filter, nameOf } = input;
  const usable = usableTypes(filter, graph, ownership);
  const needle = input.query.trim().toLocaleLowerCase();
  const shown = (typeId: number) =>
    nameOf(typeId).toLocaleLowerCase().includes(needle) &&
    (filter === 'now' ? ownership.sellersOf(typeId).length > 0 : canMake(graph, typeId, usable));
  return LIST_TIERS.map((tier) => ({
    tier,
    rows: inOrder(
      graph.tiers[tier]
        .filter((product) => shown(product.typeId))
        .map((product) => listRow(product.typeId, usable, ownership, input)),
      nameOf
    ),
  })).filter((group) => group.rows.length > 0);
}

function suppliers(
  typeId: number,
  consumers: readonly number[],
  ownership: MapOwnership
): number[] {
  const makers = ownership.makersOf(typeId);
  const local = makers.filter((id) => consumers.includes(id));
  return local.length > 0 ? local : makers;
}

export interface RawSource {
  types: PlanetType[];
  missing: boolean;
}

export interface ChainTreeNode {
  key: string;
  typeId: number;
  tier: MapTier;
  planetIds: number[];
  stoppedPlanetIds: number[];
  supply: { have: number; need: number } | null;
  source: RawSource | null;
  children: ChainTreeNode[];
}

function demandPerDay(goals: readonly Goal[], pi: PiData): Map<number, number> {
  const need = new Map<number, number>();
  const expand = (typeId: number, units: number) => {
    need.set(typeId, (need.get(typeId) ?? 0) + units);
    const schematic = pi.schematics[String(typeId)];
    if (!schematic) return;
    for (const input of schematic.inputs) {
      expand(input.typeID, (units * input.quantity) / schematic.quantity);
    }
  };
  for (const goal of goals) if (goal.unitsPerDay > 0) expand(goal.typeId, goal.unitsPerDay);
  return need;
}

const unitsOf = (offers: readonly FactoryOffer[]) =>
  offers.reduce((sum, offer) => sum + offer.unitsPerDay, 0);

function commonHosts(typeId: number, graph: MapGraph): PlanetType[] {
  return graph.planetTypes.filter((type) => hostsAlone(graph, typeId, type));
}

export function productChain(input: {
  typeId: number;
  pi: PiData;
  graph: MapGraph;
  ownership: MapOwnership;
  goals: readonly Goal[];
  planned?: readonly FactoryOffer[];
}): ChainTreeNode {
  const { typeId: productId, pi, graph, ownership, goals } = input;
  const running = (input.planned ?? []).filter(
    (offer) => waitingOn(offer, ownership.stoppedPlanets).length === 0
  );
  const added = (typeId: number, planetIds: readonly number[] | null) =>
    unitsOf(
      running.filter(
        (offer) => offer.productTypeId === typeId && (planetIds?.includes(offer.planetId) ?? true)
      )
    );
  const need = demandPerDay(goals, pi);
  const ownNeed = demandPerDay(
    goals.filter((goal) => goal.typeId === productId),
    pi
  );
  const wanted = need.has(productId);
  const goalIds = new Set(goals.map((goal) => goal.typeId));
  const common = commonHosts(productId, graph);
  const commonOwned = common.some((type) => ownership.types.has(type));

  const sourceOf = (rawId: number): RawSource => {
    const hosts = commonOwned ? common : hostsOf(rawId, pi);
    const mine = hosts.filter((type) => ownership.types.has(type));
    return {
      types: mine.length > 0 ? mine : [...hosts],
      missing: ownership.any && mine.length === 0,
    };
  };

  const build = (typeId: number, key: string, consumers: readonly number[]): ChainTreeNode => {
    const tier = graph.byId.get(typeId)!.tier;
    const planetIds = suppliers(typeId, consumers, ownership);
    const local = planetIds.length < ownership.makersOf(typeId).length;
    const required = (local && !goalIds.has(typeId) && ownNeed.get(typeId)) || need.get(typeId);
    return {
      key,
      typeId,
      tier,
      planetIds,
      stoppedPlanetIds: ownership.stoppedOn(typeId).filter((id) => planetIds.includes(id)),
      supply:
        wanted && tier > 0 && required !== undefined && planetIds.length > 0
          ? {
              have: goalIds.has(typeId)
                ? ownership.saleablePerDay(typeId) + added(typeId, null)
                : ownership.producedPerDay(typeId, planetIds) +
                  added(typeId, local ? planetIds : null),
              need: required,
            }
          : null,
      source: tier === 0 ? sourceOf(typeId) : null,
      children: (pi.schematics[String(typeId)]?.inputs ?? []).map((line) =>
        build(line.typeID, `${key}/${line.typeID}`, planetIds)
      ),
    };
  };
  return build(productId, String(productId), []);
}

export const CHAIN_NODE_WIDTH = 176;
export const CHAIN_NODE_HEIGHT = 54;
export const CHAIN_COLUMN_STEP = 232;
export const CHAIN_ROW_STEP = 66;

export interface PlacedChainNode {
  node: ChainTreeNode;
  column: MapTier;
  x: number;
  y: number;
}

export interface ChainLayoutView {
  nodes: PlacedChainNode[];
  wires: { from: PlacedChainNode; to: PlacedChainNode }[];
  width: number;
  height: number;
}

export function layoutChain(tree: ChainTreeNode): ChainLayoutView {
  const nodes: PlacedChainNode[] = [];
  const wires: ChainLayoutView['wires'] = [];
  let leaf = 0;
  const place = (node: ChainTreeNode): PlacedChainNode => {
    const children = node.children.map(place);
    const y =
      children.length > 0
        ? children.reduce((sum, child) => sum + child.y, 0) / children.length
        : leaf++ * CHAIN_ROW_STEP;
    const placed = { node, column: node.tier, x: node.tier * CHAIN_COLUMN_STEP, y };
    nodes.push(placed);
    for (const child of children) wires.push({ from: child, to: placed });
    return placed;
  };
  place(tree);
  return {
    nodes,
    wires,
    width: tree.tier * CHAIN_COLUMN_STEP + CHAIN_NODE_WIDTH,
    height: Math.max(1, leaf) * CHAIN_ROW_STEP,
  };
}

export interface GoalShortfall {
  goal: number;
  made: number;
  planned: number;
  short: number;
  stoppedPlanetIds: number[];
  reason:
    | { kind: 'add-factory'; planetId: number; factories: number; unitsPerDay: number }
    | { kind: 'no-room'; planetId: number }
    | { kind: 'stopped' }
    | { kind: 'none' };
}

function haltedPlanets(productId: number, pi: PiData, ownership: MapOwnership): number[] {
  const halted = new Set<number>();
  const walk = (typeId: number, consumers: readonly number[]) => {
    const makers = suppliers(typeId, consumers, ownership);
    const idle = ownership.stoppedOn(typeId);
    if (makers.length > 0 && makers.every((id) => idle.includes(id))) {
      for (const id of makers) halted.add(id);
    }
    for (const line of pi.schematics[String(typeId)]?.inputs ?? []) walk(line.typeID, makers);
  };
  walk(productId, []);
  return [...halted];
}

interface GoalOffersInput {
  typeId: number;
  goals: readonly Goal[];
  ownership: MapOwnership;
  offers: readonly FactoryOffer[];
  scope: ColonyScope;
  plannedIds: readonly string[];
}

function goalOffers({ typeId, goals, offers, scope, plannedIds }: GoalOffersInput) {
  const own = offers.filter((offer) => offer.productTypeId === typeId);
  const planned = plannedOffers(own, scope, plannedIds);
  return {
    goal: goals.find((each) => each.typeId === typeId)?.unitsPerDay ?? 0,
    planned,
    rest: own.filter((offer) => !planned.includes(offer)),
  };
}

export interface GoalOffer {
  id: string;
  offer: FactoryOffer;
  planned: boolean;
  second: boolean;
}

export function offerChoices(input: GoalOffersInput): GoalOffer[] {
  const { goal, planned, rest } = goalOffers(input);
  if (goal <= 0) return [];
  const have = input.ownership.restartedPerDay(input.typeId) + unitsOf(planned);
  const choice = (offer: FactoryOffer): GoalOffer => ({
    id: offerId(input.scope, offer),
    offer,
    planned: planned.includes(offer),
    second: offer.existing === 1 && offer.factories === 1,
  });
  return [...planned, ...(meetsGoal(have, goal) ? [] : rest)].map(choice);
}

export function goalShortfall(input: GoalOffersInput & { pi: PiData }): GoalShortfall | null {
  const { typeId, pi, ownership } = input;
  const { goal, planned: chosen, rest } = goalOffers(input);
  const waits = (offer: FactoryOffer) => waitingOn(offer, ownership.stoppedPlanets);
  const made = ownership.saleablePerDay(typeId);
  const planned = unitsOf(chosen.filter((offer) => waits(offer).length === 0));
  if (meetsGoal(made + planned, goal)) return null;
  const waitedOn = chosen.flatMap(waits);
  const stoppedPlanetIds = [...new Set([...haltedPlanets(typeId, pi, ownership), ...waitedOn])];
  const next = rest.at(0);
  const reason: GoalShortfall['reason'] =
    waitedOn.length > 0 || (made <= UNITS_EPSILON && stoppedPlanetIds.length > 0)
      ? { kind: 'stopped' }
      : next
        ? {
            kind: 'add-factory',
            planetId: next.planetId,
            factories: next.factories,
            unitsPerDay: next.unitsPerDay,
          }
        : chosen.length > 0
          ? { kind: 'no-room', planetId: chosen[0].planetId }
          : { kind: 'none' };
  return { goal, made, planned, short: goal - made - planned, stoppedPlanetIds, reason };
}

export interface ProductRecipe {
  inputs: { typeId: number; quantity: number }[];
  quantity: number;
  cycleMinutes: number;
}

export function productRecipe(typeId: number, pi: PiData): ProductRecipe | null {
  const schematic = pi.schematics[String(typeId)];
  if (!schematic) return null;
  return {
    inputs: schematic.inputs.map((line) => ({ typeId: line.typeID, quantity: line.quantity })),
    quantity: schematic.quantity,
    cycleMinutes: schematic.cycleTime / 60,
  };
}

export type WhereMade =
  | { kind: 'one-planet-types'; types: PlanetType[] }
  | { kind: 'several-planets' }
  | { kind: 'made'; planetIds: number[]; imports: { typeId: number; planetIds: number[] }[] }
  | { kind: 'several-missing'; missingRawIds: number[] }
  | { kind: 'no-factory-host'; types: PlanetType[] }
  | { kind: 'several-covered' }
  | { kind: 'combine-or-one'; types: PlanetType[] }
  | { kind: 'could-use'; planetIds: number[]; any: boolean }
  | { kind: 'none-yet'; types: PlanetType[] };

export function whereMade(input: {
  typeId: number;
  pi: PiData;
  graph: MapGraph;
  ownership: MapOwnership;
}): WhereMade {
  const { typeId, pi, graph, ownership } = input;
  const common = commonHosts(typeId, graph);
  if (!ownership.any) {
    return common.length > 0
      ? { kind: 'one-planet-types', types: common }
      : { kind: 'several-planets' };
  }

  const makers = ownership.makersOf(typeId);
  if (makers.length > 0) {
    const imports =
      makers.length > 1
        ? []
        : (pi.schematics[String(typeId)]?.inputs ?? []).flatMap((line) => {
            const from = ownership.makersOf(line.typeID);
            return from.length === 1 && from[0] !== makers[0]
              ? [{ typeId: line.typeID, planetIds: from }]
              : [];
          });
    return { kind: 'made', planetIds: makers, imports };
  }

  const missingRawIds = rawInputsOf(typeId, pi).filter(
    (raw) => !hostsOf(raw, pi).some((type) => ownership.types.has(type))
  );
  const { hosts } = graph.byId.get(typeId)!;
  const noHost = !hosts.some((type) => ownership.types.has(type));
  if (common.length === 0) {
    if (missingRawIds.length > 0) return { kind: 'several-missing', missingRawIds };
    return noHost ? { kind: 'no-factory-host', types: hosts } : { kind: 'several-covered' };
  }
  const mine = ownership.colonies
    .filter((colony) => common.includes(colony.planetType))
    .map((colony) => colony.planetId);
  if (mine.length > 0) {
    return { kind: 'could-use', planetIds: mine, any: mine.length > MOST_PLANETS_NAMED };
  }
  if (missingRawIds.length > 0) return { kind: 'none-yet', types: common };
  return noHost
    ? { kind: 'no-factory-host', types: hosts }
    : { kind: 'combine-or-one', types: common };
}

export function usedToMake(typeId: number, graph: MapGraph, nameOf: NameOf): number[] {
  return [...graph.byId.values()]
    .filter((product) => product.inputs.includes(typeId))
    .sort((a, b) => a.tier - b.tier || nameOf(a.typeId).localeCompare(nameOf(b.typeId)))
    .map((product) => product.typeId);
}

export interface WholeMapCell extends MapListRow {
  dimmed: boolean;
  selectable: boolean;
}

export interface WholeMapColumn {
  tier: MapTier;
  rows: WholeMapCell[];
}

export function chainTypeIds(typeId: number, graph: MapFigureSource['graph']): Set<number> {
  const chain = new Set<number>();
  const walk = (id: number) => {
    chain.add(id);
    graph.byId.get(id)?.inputs.forEach(walk);
  };
  walk(typeId);
  return chain;
}

export function wholeMap(
  input: MapFigureSource & { ownership: MapOwnership; nameOf: NameOf }
): WholeMapColumn[] {
  const { graph, ownership, nameOf } = input;
  const usable = usableTypes(ownership.any ? 'mine' : 'any', graph, ownership);
  const rowsOf = (tier: MapTier) =>
    inOrder(
      graph.tiers[tier].map((product) => listRow(product.typeId, usable, ownership, input)),
      nameOf
    );
  const rawRows = rowsOf(0).sort((a, b) => a.typeId - b.typeId);
  return MAP_TIERS.map((tier) => ({
    tier,
    rows: (tier === 0 ? rawRows : rowsOf(tier)).map((row) => ({
      ...row,
      dimmed: !canMake(graph, row.typeId, usable),
      selectable: tier > 0,
    })),
  }));
}
