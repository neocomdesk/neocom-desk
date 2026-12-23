import { describe, expect, it } from 'vitest';
import type { AccountGroup, AccountPlan } from '@/engine/pi/accountPlan';
import { planAccount } from '@/engine/pi/accountPlan';
import { STEP_MINUTES } from '@/engine/pi/planAdvice';
import { colonyScope } from '../colonyOwners';
import { chainPricing } from '../chainEstimateModel';
import { plannerPolicy } from '../goalPlannerModel';
import { buildPlanAdvice, type PlanAdviceInput } from '../planAdviceModel';
import { buildImproveView, buildMixView, type ImproveInput } from './improveView';
import { pruneRebuildTicks, rebuildTickPrefix } from './rebuildChecklist';
import {
  AQUEOUS,
  COOLANT,
  ELECTROLYTES,
  GAS,
  HOST,
  IONIC,
  MICRO,
  WATER,
  gas,
  host,
  pi,
  planInput,
} from './planFixture.testutil';

const PILOT = 7;
const SCOPE = colonyScope(undefined, PILOT);

const viewOf = (input: PlanAdviceInput, over: Partial<ImproveInput> = {}) => {
  const advice = buildPlanAdvice(input);
  return {
    advice,
    view: buildImproveView({
      advice,
      pi,
      scope: SCOPE,
      colonies: input.snapshot.colonies,
      ...over,
    }),
  };
};

const waterOnly = (level = 5) =>
  host({ id: HOST, extracts: [AQUEOUS], makes: [[WATER, 6]], level });

describe('what to change', () => {
  const { advice, view } = viewOf(planInput([waterOnly(4), gas()]));
  const change = view.changes.find((each) => each.planetId === HOST)!;

  it('lists each colony worth rebuilding with its gain over today and its Quick wins', () => {
    const colony = advice.colonies.find((each) => each.planetId === HOST)!;
    if (colony.rebuild.status !== 'change') throw new Error('expected a change');
    expect(change).toMatchObject({ fromTypeIds: [WATER], toTypeId: colony.rebuild.pick.typeId });
    expect(change.gainPerDay).toBeCloseTo(
      colony.rebuild.pick.iskPerDay - colony.afterQuickWinsPerDay!,
      6
    );
    expect(view.headline.changeCount).toBe(view.changes.length);
    expect(view.headline.todayPerDay).toBe(advice.totals.todayPerDay);
    expect(view.headline.afterPerDay).toBe(advice.totals.afterRebuildPerDay);
  });

  it('measures the alternative against today, like the main row', () => {
    const colony = advice.colonies.find((each) => each.planetId === HOST)!;
    if (colony.rebuild.status !== 'change') throw new Error('expected a change');
    const { alternative } = colony.rebuild;
    expect(change.alternative?.typeId).toBe(alternative!.typeId);
    expect(change.alternative!.gainPerDay).toBeCloseTo(
      alternative!.iskPerDay - colony.afterQuickWinsPerDay!,
      6
    );
  });

  it('shows the Command Center load after, as a share of its own budget', () => {
    expect(change.loadAfter!.level).toBeGreaterThanOrEqual(4);
    expect(change.loadAfter!.powerPercent).toBeLessThanOrEqual(100);
  });
});

describe('the checklist', () => {
  const change = viewOf(planInput([waterOnly(), gas()])).view.changes.find(
    (each) => each.planetId === HOST
  )!;
  const stage = (id: string) => change.stages.find((each) => each.stage === id)?.items ?? [];
  const target = pi.schematics[String(change.toTypeId)];

  it('goes make room, extract, build, connect', () => {
    const order = ['make-room', 'extract', 'build', 'connect'];
    const seen = change.stages.map((each) => each.stage);
    expect(seen).toEqual(order.filter((each) => (seen as string[]).includes(each)));
    expect(seen).toContain('connect');
  });

  it('says what the factories to remove are making', () => {
    const removed = stage('make-room').find((item) => item.kind === 'remove');
    expect(removed).toMatchObject({ pin: 'basic', typeIds: [WATER] });
  });

  it('ends with the product going to the launchpad, after every input reaches its factory', () => {
    const routes = stage('connect').flatMap((item) => (item.kind === 'route' ? [item] : []));
    expect(routes.at(-1)).toMatchObject({ typeIds: [change.toTypeId], toTypeId: null });
    expect(routes.at(-2)).toMatchObject({
      typeIds: target.inputs.map((input) => input.typeID),
      toTypeId: change.toTypeId,
    });
  });

  it('gives every item its own id, free of positions and tied to pilot, planet and target', () => {
    expect(new Set(change.tickIds).size).toBe(change.tickIds.length);
    const prefix = rebuildTickPrefix(SCOPE, HOST, change.toTypeId);
    expect(change.tickIds.every((id) => id.startsWith(prefix))).toBe(true);
    const again = viewOf(planInput([waterOnly(), gas()])).view.changes.find(
      (each) => each.planetId === HOST
    )!;
    expect(again.tickIds).toEqual(change.tickIds);
  });

  it('moves the extractors there are before adding any', () => {
    const rebuilt = viewOf(
      planInput([host({ extracts: [IONIC], makes: [[ELECTROLYTES, 6]], type: 'gas' }), gas()])
    ).view.changes.find((each) => each.planetId === HOST);
    const items = rebuilt?.stages.find((each) => each.stage === 'extract')?.items ?? [];
    const kinds = items.map((item) => item.kind);
    expect(kinds).toEqual(
      [...kinds].sort((a, b) => Number(a === 'add-extractor') - Number(b === 'add-extractor'))
    );
    expect(change.extractorsToday).toBe(1);
  });

  it('keeps ticks for either preference, and drops them once the planet makes the target', () => {
    const none = new Set<string>();
    const [id] = change.tickIds;
    const other = `${rebuildTickPrefix(SCOPE, HOST, COOLANT)}build:make-${COOLANT}`;
    const foreign = [
      '123:restart-stopped',
      `${rebuildTickPrefix(colonyScope(undefined, 8), HOST, 1)}x`,
    ];
    const water = [{ planetId: HOST, setup: { factories: [{ typeId: WATER, count: 1 }] } }];
    expect(pruneRebuildTicks([id, other, ...foreign], SCOPE, water, none)).toEqual([
      id,
      other,
      ...foreign,
    ]);
    const done = [
      { planetId: HOST, setup: { factories: [{ typeId: change.toTypeId, count: 1 }] } },
    ];
    expect(pruneRebuildTicks([id, ...foreign], SCOPE, done, none)).toEqual(foreign);
    expect(pruneRebuildTicks([id], SCOPE, [], none)).toEqual([]);
    expect(pruneRebuildTicks([id], SCOPE, [], none, new Set([HOST]))).toEqual([id]);
    expect(pruneRebuildTicks([id], SCOPE, done, new Set(change.tickIds))).toEqual([id]);
  });

  it('quotes the engine’s own minutes', () => {
    expect(change.minutes).toBeGreaterThanOrEqual(STEP_MINUTES.upgrade);
  });
});

describe('least hauling', () => {
  const { advice, view } = viewOf(
    planInput([waterOnly(), gas()], {
      preference: 'haul',
    })
  );

  it('says what each rebuild saves a week, and the rows add up to the headline', () => {
    expect(view.changes.length).toBeGreaterThan(0);
    const saved = view.changes.reduce((sum, change) => sum + change.savesM3PerWeek!, 0);
    expect(view.changes.every((change) => change.savesM3PerWeek! > 0)).toBe(true);
    expect(view.headline.todayM3PerWeek! - view.headline.afterM3PerWeek!).toBeCloseTo(saved, 3);
    expect(view.hauling.m3PerWeek).toBeCloseTo(view.headline.afterM3PerWeek!, 6);
    expect(view.hauling.tripsPerWeek).toBe(advice.haul.tripsPerWeek);
  });
});

describe('leave as they are', () => {
  it('lists every colony not rebuilt, with the reason, and marks the ones not measured', () => {
    const { view } = viewOf(
      planInput([
        waterOnly(),
        gas({ extracts: [], makes: [] }),
        { ...gas(), id: 40000010, noDetail: true },
      ])
    );
    const listed = [...view.changes, ...view.kept].map((each) => each.planetId).sort();
    expect(listed).toEqual([HOST, GAS, 40000010]);
    expect(view.kept.find((each) => each.planetId === 40000010)).toMatchObject({
      measured: false,
      reason: 'no-detail',
      planetType: 'gas',
    });
    expect(view.kept.find((each) => each.planetId === GAS)).toMatchObject({
      measured: false,
      reason: 'no-measured-extraction',
    });
    expect(view.hauling.complete).toBe(false);
  });
});

describe('best use of all your planets', () => {
  const input = planInput([host({ extracts: [MICRO], makes: [] }), gas()]);
  const advice = buildPlanAdvice(input);
  const group = (over: Partial<AccountGroup>): AccountGroup => ({
    typeId: COOLANT,
    planetIds: [HOST, GAS],
    iskPerDay: 9e9,
    apartPerDay: 0,
    gainPerDay: 0,
    unitsPerDay: 100,
    hostId: HOST,
    m3PerWeek: 10,
    legs: [],
    moves: [],
    buys: false,
    thin: null,
    ...over,
  });
  const plan = (groups: AccountGroup[], total: number, apart: number): AccountPlan => ({
    groups,
    totalPerDay: total,
    apartTotalPerDay: apart,
    buyGainPerDay: 0,
    haulGainPerDay: 0,
    unknownPlanetIds: [],
  });
  const mixOf = (accountPlan: AccountPlan | null, over: Partial<typeof advice> = {}) =>
    buildMixView({ ...advice, ...over }, accountPlan);

  it('stays hidden until a mix beats each planet on its own, and under least hauling', () => {
    const better = plan([group({})], 9e9, 1);
    expect(mixOf(better)).not.toBeNull();
    expect(mixOf(null)).toBeNull();
    expect(mixOf(plan([group({ typeId: null })], 5, 5))).toBeNull();
    expect(mixOf(plan([group({})], 5, 5))).toBeNull();
    expect(mixOf(better, { preference: 'haul' })).toBeNull();
  });

  it('says what to haul, what to buy, what stops and whose Quick wins to skip', () => {
    const haul = { from: GAS, to: HOST, typeId: ELECTROLYTES, unitsPerDay: 5, m3PerWeek: 7 };
    const buy = { from: 'hub' as const, to: HOST, typeId: WATER, unitsPerDay: 5, m3PerWeek: 7 };
    const asBuilt = advice.colonies.map((colony) => ({
      ...colony,
      rebuild: { status: 'keep', reason: 'already-best' } as never,
    }));
    const [change] = mixOf(plan([group({ moves: [haul, buy], buys: true })], 9e9, 1), {
      colonies: asBuilt,
    })!.changes;
    expect(change).toMatchObject({ hostId: HOST, hauls: [haul], buys: [buy] });
    expect(change.insteadOf).toEqual([
      { planetId: HOST, typeIds: [MICRO] },
      { planetId: GAS, typeIds: [ELECTROLYTES] },
    ]);
    const won = advice.colonies.filter((c) => c.quickWins.length > 0).map((c) => c.planetId);
    expect(change.skipsQuickWinsOf).toEqual(won);
  });

  it('says it replaces the rebuild, not today’s product, on a planet with one', () => {
    const { advice: rebuilt } = viewOf(planInput([waterOnly(4), gas()]));
    const colony = rebuilt.colonies.find((each) => each.planetId === HOST)!;
    if (colony.rebuild.status !== 'change') throw new Error('expected a change');
    const [change] = buildMixView(rebuilt, plan([group({})], 9e9, 1))!.changes;
    expect(change.insteadOf.find((each) => each.planetId === HOST)!.typeIds).toEqual([
      colony.rebuild.pick.typeId,
    ]);
  });

  it('gets each item and its volume from the account search itself', () => {
    const { books } = chainPricing(advice.chainBasis);
    const alone = {
      ...advice,
      colonies: advice.colonies.map((c) => ({ ...c, afterRebuildPerDay: 1_000 })),
    };
    const steps = planAccount({
      colonies: advice.chainColonies,
      policy: plannerPolicy({ maxP0Types: 2, buyTiers: [] }),
      books,
      candidates: [COOLANT],
      haul: true,
      soloPerDay: new Map(alone.colonies.map((c) => [c.planetId, c.afterRebuildPerDay])),
      pi,
    });
    let next = steps.next();
    while (!next.done) next = steps.next();
    const chain = next.value.groups.find((each) => each.typeId === COOLANT)!;
    expect(chain.moves.length).toBeGreaterThan(0);
    for (const move of chain.moves) {
      expect([WATER, ELECTROLYTES]).toContain(move.typeId);
      expect(move.m3PerWeek).toBeGreaterThan(0);
      expect(move.from).not.toBe(move.to);
    }
    const mix = mixOf(next.value, alone)!;
    const gains = mix.changes.reduce((sum, change) => sum + change.gainPerDay, 0);
    expect(gains).toBeGreaterThan(0);
    expect(gains).toBeCloseTo(mix.morePerDay, 3);
  });
});
