import { piTier } from '@/engine/pi/chain';
import { planGoals } from '@/engine/pi/goalPlan';
import { chainRates } from '@/engine/pi/goalPlanSteps/shared';
import type {
  FitLimit,
  Goal,
  GoalPlan,
  JumpsFn,
  PlannerColony,
  PlanetType,
  Shortfall,
} from '@/engine/pi/goalTypes';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import { thinSales, type ThinSales } from '@/engine/pi/salesCap';
import type { PiTier } from '@/engine/pi/types';
import type { PiData, PiFactoryKind } from '@/sde/types';
import { chainHostTypes } from '../chainEstimateModel';
import { meetsGoal } from '../goalMet';
import {
  goalPlannerInput,
  plannerColonies,
  plannerPolicy,
  type ExcludedReason,
  type PlannerColonyRow,
} from '../goalPlannerModel';
import { customsSummary, type CustomsSummary } from '../page/customsSummary';
import { adviceBase, type BuiltRow } from '../planAdvice/base';
import type { PlanAdviceInput } from '../planAdvice/types';
import { madePerDay } from '../ownSupply';
import {
  factoryOffers,
  offerId,
  offerLimit,
  plannedOffers,
  waitingOn,
  type FactoryOffer,
} from '../plannedFactory';
import { loadPercent } from '../planView';
import { hostsOf, planetTypesOf, rawInputsOf } from '../productPlanets';
import { allExtractionStopped } from '../systemPlanetModel';
import { needsLedger, planLedger, runningLedger, type GoalTables, type Source } from './goalTables';
import { runningSetup, type RunningSetup } from './runningSetup';

export interface MakeProductInput {
  advice: PlanAdviceInput;
  characterId: number;
  goals: readonly Goal[];
  disabled: ReadonlySet<number>;
  planned: readonly string[];
  maxP0Types: 1 | 2;
  buyTiers: readonly PiTier[];
  jumps?: JumpsFn;
  tradesPerDay?: ReadonlyMap<number, number>;
  vsMedianPct?: ReadonlyMap<number, number | null>;
}

export type GoalStatus =
  | 'no-goal'
  | 'covered'
  | 'restart'
  | 'fix'
  | 'fix-short'
  | 'rebuild'
  | 'crowded'
  | 'too-many'
  | 'bought'
  | 'cannot-make';

export interface FixInput {
  typeId: number;
  fromPlanetId: number;
  todayPerDay: number;
  newPerDay: number;
}

export interface GoalFix extends FactoryOffer {
  id: string;
  planned: boolean;
  sends: FixInput[];
  leavesShort: { typeId: number; perDay: number }[];
}

export type GoalBlocker =
  | {
      kind: 'missing-raw';
      rawTypeIds: number[];
      planetTypes: PlanetType[];
      perRaw: { rawTypeId: number; planetTypes: PlanetType[] }[];
      switchedOffPlanetIds: number[];
      unmeasuredPlanetIds: number[];
    }
  | {
      kind: 'short-raw';
      rawTypeId: number;
      p1TypeId: number;
      p1PerDay: number;
      retargetPlanetIds: number[];
    }
  | { kind: 'no-factory-host'; facility: PiFactoryKind; planetTypes: PlanetType[] }
  | { kind: 'host-over-budget'; planetId: number; limitedBy: FitLimit[] };

export interface GoalRowView {
  typeId: number;
  tier: PiTier;
  goalPerDay: number;
  todayPerDay: number;
  madePerDay: number;
  runningPerDay: number;
  covered: boolean;
  status: GoalStatus;
  makerPlanetIds: number[];
  stoppedPlanetIds: number[];
  fixes: GoalFix[];
  most: { perDay: number; limit: 'room' | 'supply' } | null;
  soloPerDay: number | null;
  blockers: GoalBlocker[];
  rawTypeIds: number[];
  missingRawTypeIds: number[];
  tables: GoalTables;
  vsMedianPct: number | null;
  thin: (ThinSales & { counted: false }) | null;
}

export interface SystemCustoms extends CustomsSummary {
  systemId: number;
  planetIds: number[];
}

export interface PlanetsSummary {
  counted: number;
  total: number;
  switchedOffPlanetIds: number[];
  excluded: { planetId: number; reason: ExcludedReason }[];
  customs: CustomsSummary;
  systems: SystemCustoms[];
  highestLoad: { planetId: number; cpuPercent: number; powerPercent: number } | null;
}

export interface MakeProductView {
  goals: GoalRowView[];
  planets: PlanetsSummary;
  haulDays: number;
  tripsPerWeek: number;
  failed: boolean;
}

interface Ctx {
  input: MakeProductInput;
  pi: PiData;
  rows: PlannerColonyRow[];
  colonies: PlannerColony[];
  setup: RunningSetup;
  offers: FactoryOffer[];
  stopped: ReadonlySet<number>;
  solve: (goals: readonly Goal[]) => GoalPlan | null;
}

export function buildMakeProductView(input: MakeProductInput): MakeProductView {
  const { advice, disabled } = input;
  const { pi, details, nowMs } = advice.snapshot;
  const rows = plannerColonies(advice.snapshot, { ...advice.prefs, disabled });
  const on = rows.filter((row) => !disabled.has(row.planetId));
  const setup = runningSetup(
    on.filter((row): row is BuiltRow => row.advice !== null),
    details,
    pi,
    nowMs
  );
  const { books } = adviceBase(advice);
  const colonies = goalPlannerInput(rows);
  const policy = plannerPolicy({ maxP0Types: input.maxP0Types, buyTiers: input.buyTiers });
  const solve = (goals: readonly Goal[]): GoalPlan | null => {
    try {
      return planGoals(
        {
          goals,
          colonies,
          policy,
          books: { ask: books.prices, bid: books.revenuePrices, salesTaxPct: books.salesTaxPct },
          ...(input.jumps ? { jumps: input.jumps } : {}),
        },
        pi
      );
    } catch {
      return null;
    }
  };
  const goalIds = new Set(input.goals.map((goal) => goal.typeId));
  const offers = factoryOffers(advice).filter(
    (offer) =>
      goalIds.has(offer.productTypeId) &&
      !disabled.has(offer.planetId) &&
      offer.inputs.every((line) => line.fromPlanetId === null || !disabled.has(line.fromPlanetId))
  );
  const stopped = new Set(
    rows.flatMap((row) => (row.advice && allExtractionStopped(row.advice) ? [row.planetId] : []))
  );
  const ctx: Ctx = { input, pi, rows, colonies, setup, offers, stopped, solve };

  const active = input.goals.filter((goal) => goal.unitsPerDay > 0);
  const joint = active.length === 0 ? null : solve(active);
  const fixesOf = new Map(input.goals.map((goal) => [goal.typeId, goalFixes(goal, ctx)]));
  const plannedDraw = new Map<number, number>();
  for (const fix of [...fixesOf.values()].flat().filter((each) => each.planned)) {
    for (const line of fix.inputs) {
      plannedDraw.set(line.typeId, (plannedDraw.get(line.typeId) ?? 0) + line.unitsPerDay);
    }
  }

  const goals = input.goals.map((goal) =>
    goalRow(goal, fixesOf.get(goal.typeId)!, plannedDraw.get(goal.typeId) ?? 0, joint, ctx)
  );
  for (const fix of goals.flatMap((row) => row.fixes)) fix.leavesShort = leftShort(fix, goals);

  return {
    goals,
    planets: planetsSummary(rows, advice.snapshot.customsSkill),
    haulDays: advice.cadence.haulDays,
    tripsPerWeek: 7 / advice.cadence.haulDays,
    failed: active.length > 0 && joint === null,
  };
}

function leftShort(fix: GoalFix, goals: readonly GoalRowView[]): GoalFix['leavesShort'] {
  return goals.flatMap((row) => {
    const draw = fix.inputs
      .filter((line) => line.typeId === row.typeId)
      .reduce((sum, line) => sum + line.unitsPerDay, 0);
    if (draw <= 0 || row.goalPerDay <= 0) return [];
    const without = fix.planned ? row.runningPerDay + draw : row.runningPerDay;
    const perDay = Math.max(0, without - draw);
    return meetsGoal(without, row.goalPerDay) && !meetsGoal(perDay, row.goalPerDay)
      ? [{ typeId: row.typeId, perDay }]
      : [];
  });
}

function goalFixes(goal: Goal, ctx: Ctx): GoalFix[] {
  const { input, setup } = ctx;
  if (goal.unitsPerDay <= 0) return [];
  const offers = ctx.offers.filter((offer) => offer.productTypeId === goal.typeId);
  const planned = plannedOffers(offers, input.characterId, input.planned);
  const shown = [...planned];
  let have = shown.reduce(
    (sum, offer) => sum + offer.unitsPerDay,
    madePerDay(setup.restartedPerDay, goal.typeId)
  );
  for (const offer of offers) {
    if (planned.includes(offer) || meetsGoal(have, goal.unitsPerDay)) continue;
    shown.push(offer);
    have += offer.unitsPerDay;
  }
  return shown.map((offer): GoalFix => {
    const todayFrom = (from: number, typeId: number) =>
      setup.transfers
        .filter((t) => t.from === from && t.to === offer.planetId && t.typeId === typeId)
        .reduce((sum, t) => sum + t.unitsPerHour * HOURS_PER_DAY, 0);
    return {
      ...offer,
      id: offerId(input.characterId, offer),
      planned: planned.includes(offer),
      leavesShort: [],
      sends: offer.inputs.flatMap(({ typeId, fromPlanetId, unitsPerDay }): FixInput[] => {
        if (fromPlanetId === null || fromPlanetId === offer.planetId) return [];
        const todayPerDay = todayFrom(fromPlanetId, typeId);
        return [{ typeId, fromPlanetId, todayPerDay, newPerDay: todayPerDay + unitsPerDay }];
      }),
    };
  });
}

function goalRow(
  goal: Goal,
  fixes: GoalFix[],
  plannedDraw: number,
  joint: GoalPlan | null,
  ctx: Ctx
): GoalRowView {
  const { input, pi, setup, colonies } = ctx;
  const { typeId, unitsPerDay: goalPerDay } = goal;
  const tier = piTier(typeId, pi);
  const plannedFixes = fixes.filter((fix) => fix.planned);
  const after = (units: number, added: readonly GoalFix[]) =>
    Math.max(0, units + added.reduce((sum, fix) => sum + fix.unitsPerDay, 0) - plannedDraw);
  const todayPerDay = madePerDay(setup.todayPerDay, typeId);
  const runningPerDay = madePerDay(setup.restartedPerDay, typeId);
  const made = after(
    todayPerDay,
    plannedFixes.filter((fix) => waitingOn(fix, ctx.stopped).length === 0)
  );
  const running = after(runningPerDay, plannedFixes);

  const own = ctx.offers.filter((offer) => offer.productTypeId === typeId);
  const most =
    own.length === 0
      ? null
      : {
          perDay: runningPerDay + own.reduce((sum, offer) => sum + offer.unitsPerDay, 0),
          limit: own.some((offer) => offerLimit(input.advice, offer) === 'supply')
            ? ('supply' as const)
            : ('room' as const),
        };

  const rawTypeIds = rawInputsOf(typeId, pi);
  const missingRawTypeIds = rawTypeIds.filter(
    (raw) => !colonies.some((colony) => colony.ratePerEcu.has(raw))
  );
  const { status, soloPerDay } = statusOf({ goal, made, running, most, fixes, joint, ctx });
  const thin = goalPerDay > 0 ? thinSales(goalPerDay, input.tradesPerDay?.get(typeId)) : null;
  const settled = status === 'no-goal' || status === 'covered' || status === 'restart';

  return {
    typeId,
    tier,
    goalPerDay,
    todayPerDay,
    madePerDay: made,
    runningPerDay: running,
    covered: status === 'covered',
    status,
    makerPlanetIds: planetsMaking(typeId, setup),
    stoppedPlanetIds: [
      ...new Set([
        ...[...setup.restartedPerDay].flatMap(([planetId, units]) =>
          meetsGoal(setup.todayPerDay.get(planetId)?.get(typeId) ?? 0, units.get(typeId) ?? 0)
            ? []
            : [planetId]
        ),
        ...plannedFixes.flatMap((fix) => waitingOn(fix, ctx.stopped)),
      ]),
    ],
    fixes,
    most,
    soloPerDay,
    blockers: settled || status === 'fix' || !joint ? [] : blockersOf(goal, joint, ctx),
    rawTypeIds,
    missingRawTypeIds,
    tables: tablesOf(goal, running, fixes, joint, ctx),
    vsMedianPct: input.vsMedianPct?.get(typeId) ?? null,
    thin: thin && { ...thin, counted: false },
  };
}

function planetsMaking(typeId: number, setup: RunningSetup): number[] {
  return [...setup.makes].flatMap(([planetId, products]) =>
    products.has(typeId) ? [planetId] : []
  );
}

function fractionOf(plan: GoalPlan | null, typeId: number): number {
  return plan?.achieved.find((each) => each.typeId === typeId)?.fraction ?? 0;
}

function hasHost(typeId: number, ctx: Ctx): boolean {
  if (piTier(typeId, ctx.pi) < 2) return true;
  const types = [...new Set(ctx.colonies.map((colony) => colony.planetType))];
  return chainHostTypes(typeId, ctx.pi, types).length > 0;
}

function statusOf(args: {
  goal: Goal;
  made: number;
  running: number;
  most: GoalRowView['most'];
  fixes: readonly GoalFix[];
  joint: GoalPlan | null;
  ctx: Ctx;
}): { status: GoalStatus; soloPerDay: number | null } {
  const { goal, made, running, most, fixes, joint, ctx } = args;
  const { typeId, unitsPerDay } = goal;
  const only = (status: GoalStatus) => ({ status, soloPerDay: null });
  if (unitsPerDay <= 0) return only('no-goal');
  if (meetsGoal(made, unitsPerDay)) return only('covered');
  if (meetsGoal(running, unitsPerDay)) return only('restart');
  if (most && fixes.length > 0)
    return only(meetsGoal(most.perDay, unitsPerDay) ? 'fix' : 'fix-short');
  const sources = new Set(
    joint?.demand.filter((line) => line.typeId === typeId).map((line) => line.source)
  );
  if (sources.has('bought')) return only('bought');
  if (meetsGoal(fractionOf(joint, typeId), 1)) return only('rebuild');
  if (sources.has('blocked') || !hasHost(typeId, ctx)) {
    return only(running > 0 ? 'too-many' : 'cannot-make');
  }
  const alone = ctx.input.goals.filter((each) => each.unitsPerDay > 0).length === 1;
  const solo = alone ? joint : ctx.solve([goal]);
  const fraction = fractionOf(solo, typeId);
  return {
    status: meetsGoal(fraction, 1) ? 'crowded' : 'too-many',
    soloPerDay: fraction > 0 ? fraction * unitsPerDay : null,
  };
}

function blockersOf(goal: Goal, plan: GoalPlan, ctx: Ctx): GoalBlocker[] {
  if (meetsGoal(fractionOf(plan, goal.typeId), 1)) return [];
  const { pi, rows } = ctx;
  const raws = new Set(rawInputsOf(goal.typeId, pi));
  const high = piTier(goal.typeId, pi) >= 2;
  const missing: { rawTypeId: number; planetTypes: PlanetType[] }[] = [];
  const out: GoalBlocker[] = [];
  for (const gap of plan.shortfalls) {
    switch (gap.kind) {
      case 'type-gap':
        if (raws.has(gap.p0TypeId)) {
          missing.push({ rawTypeId: gap.p0TypeId, planetTypes: gap.fixPlanetTypes });
        }
        break;
      case 'budget-gap':
        if (raws.has(gap.p0TypeId)) out.push(shortRaw(goal, plan, gap, pi));
        break;
      case 'no-factory-host':
        if (high) {
          out.push({
            kind: gap.kind,
            facility: gap.facility,
            planetTypes: chainHostTypes(goal.typeId, pi, planetTypesOf(pi)),
          });
        }
        break;
      case 'host-over-budget':
        if (high) {
          out.push({ kind: gap.kind, planetId: gap.planetId, limitedBy: [...gap.limitedBy] });
        }
    }
  }
  if (missing.length === 0) return out;
  const yields = (type: PlanetType) => missing.some((each) => each.planetTypes.includes(type));
  return [
    {
      kind: 'missing-raw',
      rawTypeIds: missing.map((each) => each.rawTypeId),
      planetTypes: planetTypesOf(pi).filter((type) =>
        missing.every((each) => hostsOf(each.rawTypeId, pi).includes(type))
      ),
      perRaw: missing,
      switchedOffPlanetIds: rows
        .filter((row) => ctx.input.disabled.has(row.planetId) && yields(row.planetType))
        .map((row) => row.planetId),
      unmeasuredPlanetIds: rows
        .filter(
          (row) =>
            !ctx.input.disabled.has(row.planetId) && row.excluded !== null && yields(row.planetType)
        )
        .map((row) => row.planetId),
    },
    ...out,
  ];
}

function shortRaw(
  goal: Goal,
  plan: GoalPlan,
  gap: Extract<Shortfall, { kind: 'budget-gap' }>,
  pi: PiData
): GoalBlocker {
  const needOf = (each: Goal) => chainRates(each, pi).made.get(gap.p1TypeId) ?? 0;
  const total = plan.goals.reduce((sum, each) => sum + needOf(each), 0);
  const share = total > 0 ? needOf(goal) / total : 1;
  return {
    kind: 'short-raw',
    rawTypeId: gap.p0TypeId,
    p1TypeId: gap.p1TypeId,
    p1PerDay: gap.p1UnitsPerHour * HOURS_PER_DAY * share,
    retargetPlanetIds: [...gap.retargetCandidates].sort((a, b) => a - b),
  };
}

function tablesOf(
  goal: Goal,
  running: number,
  fixes: readonly GoalFix[],
  joint: GoalPlan | null,
  ctx: Ctx
): GoalTables {
  const { input, pi, setup } = ctx;
  const finish = (
    ledger: ReturnType<typeof runningLedger>,
    basis: GoalTables['basis'],
    perDay: number
  ) => ledger.tables(basis, perDay, input.advice.cadence.haulDays, input.jumps, pi);

  const perDay = Math.min(running, goal.unitsPerDay);
  if (perDay > 0) {
    const plannedFixes = fixes.filter((fix) => fix.planned);
    const routed = (to: number, typeId: number): Source[] => {
      const perSource = new Map<number, number>();
      const add = (from: number, units: number) =>
        perSource.set(from, (perSource.get(from) ?? 0) + units);
      for (const t of setup.transfers) {
        if (t.to === to && t.typeId === typeId) add(t.from, t.unitsPerHour * HOURS_PER_DAY);
      }
      for (const fix of plannedFixes.filter((each) => each.planetId === to)) {
        for (const line of fix.inputs) {
          if (line.typeId === typeId && line.fromPlanetId !== null && line.fromPlanetId !== to) {
            add(line.fromPlanetId, line.unitsPerDay);
          }
        }
      }
      return [...perSource].map(([from, unitsPerDay]) => ({ from, unitsPerDay }));
    };
    const makers = new Map<number, number>();
    for (const [planetId, units] of setup.restartedPerDay) {
      const own = units.get(goal.typeId) ?? 0;
      if (own > 0) makers.set(planetId, own);
    }
    for (const fix of plannedFixes) {
      makers.set(fix.planetId, (makers.get(fix.planetId) ?? 0) + fix.unitsPerDay);
    }
    return finish(
      runningLedger({
        typeId: goal.typeId,
        perDay,
        makers: [...makers].map(([from, unitsPerDay]) => ({ from, unitsPerDay })),
        sourcesOf: routed,
        makes: (planetId, typeId) => setup.makes.get(planetId)?.has(typeId) ?? false,
        pi,
      }),
      'running',
      perDay
    );
  }
  const achieved = fractionOf(joint, goal.typeId) * goal.unitsPerDay;
  if (joint && achieved > 0) {
    return finish(planLedger(goal, joint, achieved, pi), 'plan', achieved);
  }
  return finish(needsLedger(goal, pi), 'none', goal.unitsPerDay);
}

function planetsSummary(
  rows: readonly PlannerColonyRow[],
  customsSkill: number | null
): PlanetsSummary {
  const counted = rows.filter((row) => row.enabled && row.colony !== null);
  const bySystem = new Map<number, PlannerColonyRow[]>();
  for (const row of rows) {
    bySystem.set(row.systemId, [...(bySystem.get(row.systemId) ?? []), row]);
  }
  const loads = counted.flatMap((row) => {
    if (!row.advice) return [];
    const { load } = row.advice.pinLoad;
    const { budget } = row.advice;
    if (budget.cpu <= 0 || budget.powergrid <= 0) return [];
    return [
      {
        planetId: row.planetId,
        cpuPercent: loadPercent(load.cpu, budget.cpu),
        powerPercent: loadPercent(load.powergrid, budget.powergrid),
      },
    ];
  });
  const peak = (load: (typeof loads)[number]) => Math.max(load.cpuPercent, load.powerPercent);
  return {
    counted: counted.length,
    total: rows.length,
    switchedOffPlanetIds: rows
      .filter((row) => !row.enabled && row.excluded === null)
      .map((row) => row.planetId),
    excluded: rows.flatMap((row) =>
      row.excluded === null ? [] : [{ planetId: row.planetId, reason: row.excluded }]
    ),
    customs: customsSummary(rows, customsSkill),
    systems: [...bySystem].map(([systemId, own]) => ({
      systemId,
      planetIds: own.map((row) => row.planetId),
      ...customsSummary(own, customsSkill),
    })),
    highestLoad: [...loads].sort((a, b) => peak(b) - peak(a) || a.planetId - b.planetId)[0] ?? null,
  };
}
