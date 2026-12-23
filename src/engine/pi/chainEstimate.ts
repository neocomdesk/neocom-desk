import type { PiData } from '@/sde/types';
import type { GoalPlan, JumpsFn, PlannerColony, PlannerPolicy, PriceBooks } from './goalTypes';
import { hostCandidates, planGoals, type PlanGoalsInput } from './goalPlan';
import { planBest, type BestPlan } from './planBest';

export interface ChainEstimateInput {
  typeId: number;
  colonies: readonly PlannerColony[];
  policy: PlannerPolicy;
  books: PriceBooks;
  jumps?: JumpsFn;
  allowBuy?: boolean;
  salesCapPerDay?: ReadonlyMap<number, number>;
}

export type ChainEstimate =
  | {
      status: 'estimated';
      unitsPerDay: number;
      iskPerDay: number;
      m3PerWeek: number;
      best: BestPlan;
    }
  | { status: 'needs-price'; missing: number[] }
  | { status: 'no-plan' };

const START_UNITS_PER_DAY = 0.25;
const MAX_DOUBLINGS = 20;
const BISECT_STEPS = 6;

const FULL = 1 - 1e-9;

export function reachesInFull(plan: GoalPlan): boolean {
  return (
    plan.shortfalls.length === 0 &&
    plan.achieved.length > 0 &&
    plan.achieved.every((a) => a.fraction >= FULL)
  );
}

export function estimateChain(input: ChainEstimateInput, pi: PiData): ChainEstimate {
  const steps = estimateChainSteps(input, pi);
  for (;;) {
    const next = steps.next();
    if (next.done) return next.value;
  }
}

export function* estimateChainSteps(
  input: ChainEstimateInput,
  pi: PiData
): Generator<void, ChainEstimate, void> {
  const policy: PlannerPolicy = input.allowBuy ? input.policy : { ...input.policy, buyTiers: [] };
  const planFor = (unitsPerDay: number): PlanGoalsInput => ({
    goals: [{ typeId: input.typeId, unitsPerDay }],
    colonies: input.colonies,
    policy,
    books: input.books,
    ...(input.jumps ? { jumps: input.jumps } : {}),
    ...(input.salesCapPerDay ? { salesCapPerDay: input.salesCapPerDay } : {}),
  });
  let lastHost: number | undefined;
  function* reaches(unitsPerDay: number): Generator<void, boolean, void> {
    const plan = planFor(unitsPerDay);
    const hosts = hostCandidates(plan, pi);
    if (hosts.length <= 1) return reachesInFull(planGoals(plan, pi));
    const order = hosts.filter((id) => id !== lastHost);
    if (lastHost !== undefined && order.length < hosts.length) order.unshift(lastHost);
    for (const hostPlanetId of order) {
      yield;
      if (!reachesInFull(planGoals({ ...plan, hostPlanetId }, pi))) continue;
      lastHost = hostPlanetId;
      return true;
    }
    return false;
  }

  let reached: number | null = null;
  let missed: number | null = null;
  for (let i = 0, rate = START_UNITS_PER_DAY; i <= MAX_DOUBLINGS; i += 1, rate *= 2) {
    if (!(yield* reaches(rate))) {
      missed = rate;
      break;
    }
    reached = rate;
  }
  if (reached === null) return { status: 'no-plan' };
  if (missed !== null) {
    let lo = reached;
    let hi = missed;
    for (let i = 0; i < BISECT_STEPS; i += 1) {
      const mid = (lo + hi) / 2;
      if (yield* reaches(mid)) {
        lo = mid;
        reached = mid;
      } else {
        hi = mid;
      }
    }
  }

  yield;
  const best = planBest(planFor(reached), pi);
  if (best.economics.status === 'needs-price') {
    return { status: 'needs-price', missing: best.economics.missing };
  }
  return {
    status: 'estimated',
    unitsPerDay: reached,
    iskPerDay: best.economics.netPerHour * 24,
    m3PerWeek: best.plan.hauling.m3PerWeek,
    best,
  };
}
