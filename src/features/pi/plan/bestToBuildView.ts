import { isPriceSpike } from '@/engine/market/priceVsMedian';
import { piTier } from '@/engine/pi/chain';
import type { PlanetType } from '@/engine/pi/goalTypes';
import {
  rankRecipes,
  type RecipeFilter,
  type RecipeFit,
  type RecipeRank,
} from '@/engine/pi/planRecipes';
import { thinSales, type ThinSales } from '@/engine/pi/salesCap';
import type { CharacterPlanet } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { chainHostTypes, chainProductIds, type ChainEstimateView } from '../chainEstimateModel';
import { buildHowTo, setupParts, type HowTo } from '../findBestHowTo';
import type { PlanAdvice } from '../planAdviceModel';
import { canMakeWith, hostsOf, planetTypesOf, rawInputsOf } from '../productPlanets';
import type { ChainEstimateOf } from '../useChainEstimates';

export const TOP_RECIPES = 5;

export interface BestToBuildInput {
  advice: PlanAdvice;
  pi: PiData;
  colonies: readonly Pick<CharacterPlanet, 'planet_id' | 'planet_type'>[];
  filter: RecipeFilter;
  chainOf: ChainEstimateOf;
  tradesPerDay?: ReadonlyMap<number, number>;
  vsMedianPct?: ReadonlyMap<number, number | null>;
}

export interface BuildRow {
  recipe: RecipeRank;
  typeId: number;
  tier: 1 | 2;
  planetType: PlanetType;
  hostTypes: PlanetType[];
  ownPlanetIds: number[];
  iskPerDay: number;
  unitsPerDay: number | null;
  m3PerWeek: number | null;
  parts: ReturnType<typeof setupParts> | null;
  fit: RecipeFit | null;
  howTo: HowTo | null;
  spikePct: number | null;
  thin: (ThinSales & { counted: false }) | null;
}

export interface AddPlanetRow {
  planetType: PlanetType;
  unlocks: number[];
  best: { typeId: number; iskPerDay: number } | null;
  gainPerDay: number | null;
}

export interface AddPlanetView {
  slots: { used: number; allowed: number; free: number; assumed: boolean };
  givesUp: { planetId: number; name: string | null; perDay: number } | null;
  someUnmeasured: boolean;
  rows: AddPlanetRow[];
}

export interface ChainRaw {
  rawTypeId: number;
  hostTypes: readonly PlanetType[];
  ownPlanetIds: number[];
}

export interface ChainSources {
  raws: ChainRaw[];
  missingRawTypeIds: number[];
  hostTypes: PlanetType[];
  ownHostPlanetIds: number[];
  makeable: boolean;
}

export interface BiggerChainRow {
  typeId: number;
  estimate: ChainEstimateView;
  sources: ChainSources;
}

export interface BestToBuildView {
  hasColonies: boolean;
  top: BuildRow[];
  rest: BuildRow[];
  unpricedCount: number;
  needsHigherCcCount: number;
  basis: PlanAdvice['rankingBasis'];
  addPlanet: AddPlanetView | null;
  biggerChains: { rows: BiggerChainRow[]; pending: boolean } | null;
}

type OwnColony = BestToBuildInput['colonies'][number];

const planetsOf = (colonies: readonly OwnColony[], types: readonly PlanetType[]): number[] =>
  colonies
    .filter((colony) => types.includes(colony.planet_type))
    .map((colony) => colony.planet_id)
    .sort((a, b) => a - b);

function oneHostTypes(typeId: number, pi: PiData): PlanetType[] {
  const raws = rawInputsOf(typeId, pi);
  return planetTypesOf(pi).filter((type) => raws.every((raw) => hostsOf(raw, pi).includes(type)));
}

export function chainSources(
  typeId: number,
  colonies: readonly OwnColony[],
  pi: PiData
): ChainSources {
  const own = new Set(colonies.map((colony) => colony.planet_type));
  const raws = rawInputsOf(typeId, pi).map((rawTypeId): ChainRaw => {
    const hostTypes = hostsOf(rawTypeId, pi);
    return { rawTypeId, hostTypes, ownPlanetIds: planetsOf(colonies, hostTypes) };
  });
  const hostTypes = chainHostTypes(typeId, pi, planetTypesOf(pi));
  const ownHostPlanetIds = planetsOf(colonies, hostTypes);
  return {
    raws,
    missingRawTypeIds: raws.flatMap((raw) =>
      raw.ownPlanetIds.length === 0 ? [raw.rawTypeId] : []
    ),
    hostTypes,
    ownHostPlanetIds,
    makeable: canMakeWith(typeId, pi, own) && ownHostPlanetIds.length > 0,
  };
}

function buildRow(recipe: RecipeRank, input: BestToBuildInput): BuildRow {
  const { pi, colonies, vsMedianPct, tradesPerDay } = input;
  const { layout, typeId } = recipe;
  const thin = layout ? thinSales(layout.unitsPerDay, tradesPerDay?.get(typeId)) : null;
  const howTo = buildHowTo(recipe, pi);
  const pct = vsMedianPct?.get(typeId) ?? null;
  return {
    recipe,
    typeId,
    tier: recipe.tier,
    planetType: recipe.useType,
    hostTypes: recipe.hostTypes,
    ownPlanetIds: planetsOf(colonies, recipe.haveTypes),
    iskPerDay: recipe.iskPerDay,
    unitsPerDay: layout?.unitsPerDay ?? null,
    m3PerWeek: howTo?.m3PerWeek ?? null,
    parts: layout ? setupParts(layout.pins) : null,
    fit: layout?.fit ?? null,
    howTo,
    spikePct: isPriceSpike(pct) ? pct : null,
    thin: thin && { ...thin, counted: false },
  };
}

export function addPlanetView(
  input: Pick<BestToBuildInput, 'advice' | 'pi' | 'colonies'>
): AddPlanetView {
  const { advice, pi, colonies } = input;
  const { used, allowed, free, assumed } = advice.slots;
  const own = new Set(colonies.map((colony) => colony.planet_type));
  const measured = advice.colonies.flatMap((colony) =>
    colony.afterQuickWinsPerDay === null
      ? []
      : [{ planetId: colony.planetId, name: colony.name, perDay: colony.afterQuickWinsPerDay }]
  );
  const lowest = measured.sort((a, b) => a.perDay - b.perDay || a.planetId - b.planetId)[0] ?? null;
  const givesUp = free > 0 ? null : lowest;
  const givenUp = free > 0 ? 0 : (lowest?.perDay ?? null);

  const fitting = advice.recipeRows.filter((row) => !row.needsCcLevel);
  const tagged = new Set(advice.recipeRows.map((row) => row.typeId));
  const buildable = new Set(fitting.map((row) => row.typeId));
  const fresh = Object.keys(pi.schematics)
    .map(Number)
    .filter((typeId) => piTier(typeId, pi) <= 2)
    .filter((typeId) => !tagged.has(typeId) || buildable.has(typeId))
    .map((typeId) => ({ typeId, hosts: oneHostTypes(typeId, pi) }))
    .filter(({ hosts }) => !hosts.some((type) => own.has(type)));

  const rows = planetTypesOf(pi)
    .filter((type) => !own.has(type))
    .map((planetType): AddPlanetRow => {
      const unlocks = fresh
        .filter(({ hosts }) => hosts.includes(planetType))
        .map(({ typeId }) => typeId)
        .sort((a, b) => a - b);
      const best = rankRecipes({
        rows: fitting.filter(
          (row) => row.planetType === planetType && unlocks.includes(row.typeId)
        ),
        haveTypes: [planetType],
        filter: 'any',
      }).recipes[0];
      return {
        planetType,
        unlocks,
        best: best ? { typeId: best.typeId, iskPerDay: best.iskPerDay } : null,
        gainPerDay: best && givenUp !== null ? best.iskPerDay - givenUp : null,
      };
    })
    .sort(
      (a, b) =>
        (b.gainPerDay ?? -Infinity) - (a.gainPerDay ?? -Infinity) ||
        (b.best?.iskPerDay ?? 0) - (a.best?.iskPerDay ?? 0) ||
        a.planetType.localeCompare(b.planetType)
    );
  return {
    slots: { used, allowed, free, assumed },
    givesUp,
    someUnmeasured: measured.length < colonies.length,
    rows,
  };
}

function biggerChains(input: BestToBuildInput): BestToBuildView['biggerChains'] {
  const { pi, colonies, chainOf } = input;
  const makeable = chainProductIds(pi)
    .map((typeId) => ({ typeId, sources: chainSources(typeId, colonies, pi) }))
    .filter(({ sources }) => sources.makeable)
    .map((each) => ({ ...each, estimate: chainOf(each.typeId) }));
  return {
    rows: makeable
      .flatMap(({ typeId, sources, estimate }): BiggerChainRow[] =>
        estimate && estimate.iskPerDay > 0 ? [{ typeId, estimate, sources }] : []
      )
      .sort((a, b) => b.estimate.iskPerDay - a.estimate.iskPerDay || a.typeId - b.typeId),
    pending: makeable.some(({ estimate }) => estimate === undefined),
  };
}

export function buildBestToBuildView(input: BestToBuildInput): BestToBuildView {
  const { advice, pi, colonies, filter } = input;
  const hasColonies = colonies.length > 0;
  const types = hasColonies
    ? [...new Set(colonies.map((colony) => colony.planet_type))]
    : planetTypesOf(pi);
  const usable = advice.recipeRows.filter((row) => types.includes(row.planetType));
  const { recipes, unpriced } = rankRecipes({
    rows: usable,
    haveTypes: types,
    filter,
    unpriced: advice.recipes.unpriced,
  });
  const rows = recipes
    .filter((recipe) => !recipe.needsCcLevel)
    .map((recipe) => buildRow(recipe, input));
  const wanted = (typeId: number) =>
    filter === 'any' || piTier(typeId, pi) === (filter === 'p1' ? 1 : 2);
  return {
    hasColonies,
    top: rows.slice(0, TOP_RECIPES),
    rest: rows.slice(TOP_RECIPES),
    unpricedCount: unpriced.filter(
      (typeId) => wanted(typeId) && oneHostTypes(typeId, pi).some((type) => types.includes(type))
    ).length,
    needsHigherCcCount: recipes.filter((recipe) => recipe.needsCcLevel).length,
    basis: advice.rankingBasis,
    addPlanet: hasColonies ? addPlanetView(input) : null,
    biggerChains: hasColonies ? biggerChains(input) : null,
  };
}
