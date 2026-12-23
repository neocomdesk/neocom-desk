import { describe, expect, it } from 'vitest';
import { volumeOf } from '@/engine/pi/haulEffort';
import { hubBooks } from '../planAdviceModel';
import { plannedFactoryId } from '../plannedFactory';
import { buildMakeProductView, type MakeProductInput } from './makeProductView';
import {
  AQUEOUS,
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  NO_PRICES,
  ROBOTICS,
  NULLSEC_SYSTEM,
  SYSTEM,
  TEST_CULTURES,
  WATER,
  barren,
  gas,
  host,
  pi,
  planInput,
} from './planFixture.testutil';

const PILOT = 7;
const ID = plannedFactoryId(PILOT, HOST, COOLANT);

const view = (over: Partial<MakeProductInput> & { perDay?: number } = {}) =>
  buildMakeProductView({
    advice: planInput(),
    characterId: PILOT,
    goals: [{ typeId: COOLANT, unitsPerDay: over.perDay ?? 240 }],
    disabled: new Set(),
    planned: [],
    maxP0Types: 2,
    buyTiers: [],
    ...over,
  });

describe('a goal the running factories feed', () => {
  it('is covered by today’s measured output, not by a solved plan', () => {
    const [row] = view({ perDay: 100 }).goals;
    expect(row.status).toBe('covered');
    expect(row.todayPerDay).toBeCloseTo(120, 6);
    expect(row.makerPlanetIds).toEqual([HOST]);
    expect(row.fixes).toEqual([]);
    expect(row.blockers).toEqual([]);
  });

  it('counts what one planet sends another as used, not as made for sale', () => {
    const [row] = view({ goals: [{ typeId: ELECTROLYTES, unitsPerDay: 960 }] }).goals;
    expect(row.todayPerDay).toBeCloseTo(960, 6);
  });

  it('leaves out a planet whose factories have no raw material', () => {
    const idle = host({
      id: 40000006,
      extracts: [AQUEOUS],
      makes: [
        [WATER, 1],
        [ELECTROLYTES, 2],
      ],
    });
    const goals = [{ typeId: ELECTROLYTES, unitsPerDay: 960 }];
    const [row] = view({ advice: planInput([host(), gas(), idle]), goals }).goals;
    const [without] = view({ goals }).goals;
    expect(row.makerPlanetIds).toEqual([GAS]);
    expect(row.todayPerDay).toBeCloseTo(without.todayPerDay, 6);
    expect(JSON.stringify(row.tables)).not.toContain(String(idle.id));
  });

  it('asks for a restart when the extractors stopped, and says which planet', () => {
    const advice = planInput([host({ expiresInHours: -3 }), gas()]);
    const [row] = view({ advice, perDay: 100 }).goals;
    expect(row).toMatchObject({ status: 'restart', todayPerDay: 0, stoppedPlanetIds: [HOST] });
    expect(row.runningPerDay).toBeCloseTo(120, 6);
  });
});

describe('a goal one more factory reaches', () => {
  it('offers it with the new total to send, up from today’s', () => {
    const [row] = view().goals;
    expect(row.status).toBe('fix');
    expect(row.madePerDay).toBeCloseTo(120, 6);
    expect(row.fixes).toHaveLength(1);
    const [fix] = row.fixes;
    expect(fix).toMatchObject({ id: ID, planetId: HOST, factories: 1, planned: false });
    expect(fix.gainPerDay).toBeGreaterThan(0);
    expect(fix.sends).toHaveLength(1);
    expect(fix.sends[0]).toMatchObject({ typeId: ELECTROLYTES, fromPlanetId: GAS });
    expect(fix.sends[0].todayPerDay).toBeCloseTo(960, 6);
    expect(fix.sends[0].newPerDay).toBeCloseTo(1_920, 6);
    expect(row.most).toMatchObject({ limit: 'supply' });
    expect(row.most!.perDay).toBeCloseTo(240, 6);
    expect(row.blockers).toEqual([]);
  });

  it('sizes the fix and its gain to the goal', () => {
    const full = view().goals[0].fixes[0];
    const half = view({ perDay: 180 }).goals[0].fixes[0];
    expect(half.unitsPerDay).toBeCloseTo(60, 6);
    expect(half.gainPerDay).toBeCloseTo(full.gainPerDay! / 2, 6);
    expect(half.sends[0].newPerDay).toBeCloseTo(1_440, 6);
  });

  it('covers the goal once the factory is planned, and its tables follow', () => {
    const [row] = view({ planned: [ID] }).goals;
    expect(row).toMatchObject({ status: 'covered', covered: true });
    expect(row.madePerDay).toBeCloseTo(240, 6);
    expect(row.todayPerDay).toBeCloseTo(120, 6);
    const legs = row.tables.legs.map((leg) => [leg.from, leg.to, leg.typeId]);
    expect(legs).toEqual([
      [GAS, HOST, ELECTROLYTES],
      [HOST, 'hub', COOLANT],
    ]);
    expect(row.tables.legs[0].unitsPerDay).toBeCloseTo(1_920, 6);
  });

  it('counts a planned factory only once its planets’ extractors run', () => {
    const advice = planInput([host({ expiresInHours: -3 }), gas()]);
    const [row] = view({ advice, planned: [ID] }).goals;
    expect(row).toMatchObject({ status: 'restart', madePerDay: 0, stoppedPlanetIds: [HOST] });
    expect(row.runningPerDay).toBeCloseTo(240, 6);
  });

  it('says how much is the most when the goal is out of reach', () => {
    const [row] = view({ perDay: 1_000 }).goals;
    expect(row.status).toBe('fix-short');
    expect(row.most!.perDay).toBeCloseTo(240, 6);
  });

  it('drops the fix when its source planet is left out', () => {
    const [row] = view({ disabled: new Set([GAS]) }).goals;
    expect(row.fixes).toEqual([]);
    expect(row.status).toBe('too-many');
    expect(row.blockers[0]).toMatchObject({
      kind: 'missing-raw',
      switchedOffPlanetIds: [GAS],
    });
  });

  it('takes a planned factory’s inputs off a goal for that input', () => {
    const goals = [
      { typeId: COOLANT, unitsPerDay: 240 },
      { typeId: ELECTROLYTES, unitsPerDay: 960 },
    ];
    const before = view({ goals }).goals;
    expect(before[1].status).toBe('covered');
    expect(before[0].fixes[0].leavesShort).toEqual([{ typeId: ELECTROLYTES, perDay: 0 }]);
    const [coolant, electrolytes] = view({ goals, planned: [ID] }).goals;
    expect(coolant.fixes[0].leavesShort).toEqual([{ typeId: ELECTROLYTES, perDay: 0 }]);
    expect(electrolytes.madePerDay).toBeCloseTo(0, 6);
    expect(electrolytes.status).not.toBe('covered');
  });
});

describe('the tables of a goal', () => {
  it('list each leg and every step down to the raw materials, from the running setup', () => {
    const { tables } = view({ perDay: 100 }).goals[0];
    expect(tables.basis).toBe('running');
    const at = (typeId: number) => tables.needs.find((need) => need.typeId === typeId)!;
    expect(tables.needs).toHaveLength(5);
    expect(at(COOLANT)).toMatchObject({ planetIds: [HOST], factories: 1, bought: false });
    expect(at(ELECTROLYTES)).toMatchObject({ planetIds: [GAS] });
    expect(at(ELECTROLYTES).perDay).toBeCloseTo(800, 6);
    expect(at(WATER)).toMatchObject({ planetIds: [HOST] });
    expect(at(AQUEOUS)).toMatchObject({ planetIds: [HOST], factories: null });
    expect(tables.m3PerTrip).toBeCloseTo(
      800 * volumeOf(ELECTROLYTES, pi) + 100 * volumeOf(COOLANT, pi),
      6
    );
  });

  it('carry a trip’s worth at the pilot’s haul cadence, with the jumps when known', () => {
    const daily = view({ perDay: 100 }).goals[0].tables;
    const weekly = view({
      perDay: 100,
      advice: planInput(undefined, { cadence: { restartDays: 3, haulDays: 7 } }),
      jumps: (_from, to) => (to === 'hub' ? 19 : 0),
    }).goals[0].tables;
    expect(weekly.m3PerTrip).toBeCloseTo(daily.m3PerTrip * 7, 6);
    expect(weekly.legs.map((leg) => leg.jumps)).toEqual([0, 19]);
    expect(daily.legs.map((leg) => leg.jumps)).toEqual([null, null]);
  });

  it('say an input no own planet makes is bought', () => {
    const { tables } = view({ perDay: 100, disabled: new Set([GAS]) }).goals[0];
    expect(tables.needs.find((need) => need.typeId === ELECTROLYTES)).toMatchObject({
      planetIds: [],
      bought: true,
    });
    expect(tables.legs[0]).toMatchObject({ from: 'hub', to: HOST });
  });

  it('follow the solved plan for a product nobody makes yet', () => {
    const { tables, status } = view({
      goals: [{ typeId: TEST_CULTURES, unitsPerDay: 24 }],
    }).goals[0];
    expect(status).toBe('rebuild');
    expect(tables.basis).toBe('plan');
    expect(tables.perDay).toBeCloseTo(24, 6);
    expect(tables.legs.at(-1)).toMatchObject({ to: 'hub', typeId: TEST_CULTURES });
    expect(tables.legs.at(-1)!.unitsPerDay).toBeCloseTo(24, 6);
  });
});

describe('what is in the way', () => {
  it('names the missing raws of the goal that needs them, and one planet type with both', () => {
    const rows = view({
      advice: planInput([host(), gas(), barren()]),
      goals: [
        { typeId: COOLANT, unitsPerDay: 240 },
        { typeId: ROBOTICS, unitsPerDay: 30 },
      ],
    }).goals;
    expect(rows[0].blockers).toEqual([]);
    expect(rows[1].status).toBe('cannot-make');
    const [blocker] = rows[1].blockers;
    if (blocker.kind !== 'missing-raw') throw new Error('expected missing raws');
    expect(blocker.rawTypeIds).toEqual(rows[1].missingRawTypeIds);
    expect(blocker.rawTypeIds).toHaveLength(2);
    expect(blocker.planetTypes).toEqual(['lava', 'plasma']);
    expect(rows[1].tables.basis).toBe('none');
  });

  it('tells a goal the others crowd out from one that can’t be made', () => {
    const goals = [
      { typeId: TEST_CULTURES, unitsPerDay: 100 },
      { typeId: ELECTROLYTES, unitsPerDay: 9_000 },
      { typeId: WATER, unitsPerDay: 9_000 },
    ];
    const alone = view({ goals: goals.slice(0, 1) }).goals[0];
    expect(alone.status).toBe('rebuild');
    const [crowded] = view({ goals }).goals;
    expect(crowded.status).toBe('crowded');
    expect(crowded.soloPerDay).toBeCloseTo(100, 6);
    expect(crowded.blockers.length).toBeGreaterThan(0);
  });

  it('says too many when the planets fall short even alone', () => {
    const [row] = view({ goals: [{ typeId: TEST_CULTURES, unitsPerDay: 50_000 }] }).goals;
    expect(row.status).toBe('too-many');
    expect(row.blockers.length).toBeGreaterThan(0);
  });

  it('does not call a product the plan would buy something the planets make', () => {
    const [row] = view({
      goals: [{ typeId: TEST_CULTURES, unitsPerDay: 24 }],
      buyTiers: [2],
      advice: planInput([gas()]),
    }).goals;
    expect(row.status).toBe('bought');
  });

  it('keeps an empty goal in place and asks for a number', () => {
    const rows = view({
      goals: [
        { typeId: ROBOTICS, unitsPerDay: 0 },
        { typeId: COOLANT, unitsPerDay: 100 },
      ],
    }).goals;
    expect(rows.map((row) => row.typeId)).toEqual([ROBOTICS, COOLANT]);
    expect(rows[0].status).toBe('no-goal');
  });
});

describe('without prices', () => {
  it('still answers every goal, with the gain left out', () => {
    const advice = planInput(undefined, { books: hubBooks(NO_PRICES, 5) });
    const result = view({ advice });
    expect(result.failed).toBe(false);
    expect(result.goals[0]).toMatchObject({ status: 'fix' });
    expect(result.goals[0].fixes[0].gainPerDay).toBeNull();
    const other = view({ advice, goals: [{ typeId: TEST_CULTURES, unitsPerDay: 24 }] });
    expect(other.goals[0].status).toBe('rebuild');
  });
});

describe('planets and customs', () => {
  it('counts the planets in, the customs per system and the fullest Command Center', () => {
    const advice = planInput([
      host(),
      gas(),
      { ...gas(), id: 40000009, system: NULLSEC_SYSTEM },
      { ...gas(), id: 40000010, noDetail: true },
    ]);
    const { planets } = view({ advice, disabled: new Set([GAS]) });
    expect(planets).toMatchObject({ counted: 2, total: 4, switchedOffPlanetIds: [GAS] });
    expect(planets.excluded).toEqual([{ planetId: 40000010, reason: 'no-detail' }]);
    expect(planets.customs.rate).toBeNull();
    expect(planets.systems.map((system) => system.systemId)).toEqual([SYSTEM, NULLSEC_SYSTEM]);
    expect(planets.systems[0]).toMatchObject({ assumed: false });
    expect(planets.systems[1]).toMatchObject({ assumed: true, rate: 0.1 });
    expect(planets.highestLoad?.planetId).toBe(HOST);
    expect(planets.highestLoad!.powerPercent).toBeGreaterThan(0);
  });
});

describe('price and sales warnings', () => {
  it('carry the region’s own numbers', () => {
    const [row] = view({
      tradesPerDay: new Map([[COOLANT, 310]]),
      vsMedianPct: new Map([[COOLANT, 34]]),
    }).goals;
    expect(row.vsMedianPct).toBe(34);
    expect(row.thin).toMatchObject({ planPerDay: 240, tradesPerDay: 310, counted: false });
  });
});
