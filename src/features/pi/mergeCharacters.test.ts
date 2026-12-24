import { describe, expect, it } from 'vitest';
import { colonyScope } from './colonyOwners';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { plannerColonies } from './goalPlannerModel';
import { mergeCharacters, type PlannerPilot } from './mergeCharacters';
import type { PilotPiSkills } from './pilotPiSkills';
import { buildPlanAdvice } from './planAdviceModel';
import { factoryOffers, offerId } from './plannedFactory';
import { barren, gas, host, planInput, snapshotOf } from './plan/planFixture.testutil';
import { planetNamer } from './plan/planNames';

const ME = 7;
const ALT = 8;
const FULL: PilotPiSkills = {
  customs: 5,
  accounting: 5,
  commandCenterUpgrades: 5,
  interplanetaryConsolidation: 5,
};

type Sample = Parameters<typeof snapshotOf>[0];

function pilot(characterId: number, colonies: Sample, skills = FULL): PlannerPilot {
  const { colonies: planets, details } = snapshotOf(colonies);
  return {
    characterId,
    name: `Pilot ${characterId}`,
    skills,
    colonies: planets.map((planet) => ({ planet, detail: details.get(planet.planet_id) ?? null })),
  };
}

function own(colonies: Sample, over: Partial<GoalPlannerSnapshot> = {}): GoalPlannerSnapshot {
  return {
    ...snapshotOf(colonies),
    needsReauth: false,
    fetchFailed: false,
    fetchedAt: null,
    planetNames: new Map([[host().id, 'Tanoo I']]),
    systemNames: new Map(),
    customsOverrides: {},
    accountingLevel: 5,
    planetRadiusKm: new Map([host(), gas(), barren()].map(({ id }) => [id, 3_000])),
    ...over,
  };
}

const PLACES = { planetNames: new Map(), systemNames: new Map(), securityBySystem: new Map() };
const merge = (pilots: PlannerPilot[], over: Partial<GoalPlannerSnapshot> = {}) =>
  mergeCharacters(own([host()], over), pilots, PLACES);
const t = ((key: string, values: Record<string, unknown>) =>
  key === 'piShared.planetOf' ? `${values.planet} (${values.character})` : `${values.id}`) as never;

describe('mergeCharacters', () => {
  it('holds every character’s planets, each with its owner', () => {
    const merged = merge([pilot(ME, [host()]), pilot(ALT, [gas()])]);
    expect(merged.colonies.map((colony) => colony.planet_id)).toEqual([host().id, gas().id]);
    expect(merged.owners?.get(gas().id)).toMatchObject({ characterId: ALT, planetId: gas().id });
  });

  it('keeps two colonies on one planet apart, and keys both by the real planet', () => {
    const merged = merge([pilot(ME, [host()]), pilot(ALT, [host()])]);
    const [mine, theirs] = merged.colonies.map((colony) => colony.planet_id);
    expect(mine).toBe(host().id);
    expect(theirs).not.toBe(mine);
    expect(merged.details.size).toBe(2);
    const { keyOf } = colonyScope(merged.owners, ME);
    expect([mine, theirs].map(keyOf)).toEqual([`${ME}:${host().id}`, `${ALT}:${host().id}`]);
    const name = planetNamer(merged, ME, t);
    expect([mine, theirs].map(name)).toEqual(['Tanoo I', `Tanoo I (Pilot ${ALT})`]);
  });

  it('prices each planet with its owner’s customs skill and saved rate', () => {
    const pilots = [pilot(ME, [host()]), pilot(ALT, [gas(), barren()], { ...FULL, customs: 0 })];
    const merged = merge(pilots, { colonyCustoms: { [ALT]: { [barren().id]: 0.03 } } });
    const rate = new Map(
      plannerColonies(merged, { ...planInput().prefs, disabled: new Set() }).map((row) => [
        row.planetId,
        row.taxRate,
      ])
    );
    expect(rate.get(gas().id)).toBeGreaterThan(rate.get(host().id)!);
    expect(rate.get(barren().id)).toBe(0.03);
  });

  it('adds up planet slots, and builds the next planet with the best character who has a slot', () => {
    const full = { ...FULL, interplanetaryConsolidation: 0, commandCenterUpgrades: 5 };
    const free = { ...FULL, interplanetaryConsolidation: 1, commandCenterUpgrades: 3 };
    const merged = merge([pilot(ME, [host()], full), pilot(ALT, [gas()], free)]);
    expect(merged.crew).toEqual({
      commandCenterUpgrades: 3,
      slots: { allowed: 3, max: 12, assumed: false },
    });
  });

  it('counts at least the planets a character already has when the slot skill is unknown', () => {
    const unknown = { ...FULL, interplanetaryConsolidation: null };
    const merged = merge([pilot(ME, [host()]), pilot(ALT, [gas(), barren()], unknown)]);
    expect(merged.crew?.slots.assumed).toBe(true);
    expect(merged.crew?.slots.allowed).toBeGreaterThanOrEqual(8);
  });

  it('feeds one character’s factories from another character’s extractors', () => {
    const inputOf = (pilots: PlannerPilot[]) => {
      const snapshot = merge(pilots);
      return planInput([], { snapshot, planetNames: snapshot.planetNames });
    };
    const alone = inputOf([pilot(ME, [host({ extracts: [], makes: host().makes })])]);
    const together = inputOf([pilot(ME, [host()]), pilot(ALT, [gas()])]);
    expect(factoryOffers(alone)).toEqual([]);
    const [offer] = factoryOffers(together);
    expect(offer.inputs.map((line) => line.fromPlanetId)).toContain(gas().id);
    expect(offerId(colonyScope(together.snapshot.owners, ME), offer)).toMatch(
      `${ME}:${host().id}:`
    );
    expect(buildPlanAdvice(together).colonies).toHaveLength(2);
  });
});
