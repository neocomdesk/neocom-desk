import type { PiData } from '@/sde/types';
import { piTier } from '@/engine/pi/chain';
import { chainRates, factoriesFor } from '@/engine/pi/goalPlanSteps/shared';
import type { FlowEnd, Goal, GoalPlan, JumpsFn } from '@/engine/pi/goalTypes';
import { legJumps, volumeOf } from '@/engine/pi/haulEffort';
import { HOURS_PER_DAY } from '@/engine/pi/planAdvice';
import type { PiTier } from '@/engine/pi/types';
import { planetsMaking, type RunningSetup } from './runningSetup';

export interface HaulLeg {
  from: FlowEnd;
  to: FlowEnd;
  typeId: number;
  unitsPerDay: number;
  m3PerTrip: number;
  jumps: number | null;
}

export interface NeedRow {
  typeId: number;
  tier: PiTier;
  perDay: number;
  factories: number | null;
  planetIds: number[];
  bought: boolean;
}

export interface GoalTables {
  basis: 'running' | 'plan' | 'none';
  perDay: number;
  legs: HaulLeg[];
  needs: NeedRow[];
  m3PerTrip: number;
}

export interface Source {
  from: FlowEnd;
  unitsPerDay: number;
}

const EPSILON = 1e-9;

export class Ledger {
  private readonly legs = new Map<string, Source & { to: FlowEnd; typeId: number }>();
  private readonly made = new Map<number, { perDay: number; from: Set<FlowEnd> }>();

  need(typeId: number, unitsPerDay: number, from?: FlowEnd): void {
    const entry = this.made.get(typeId) ?? { perDay: 0, from: new Set<FlowEnd>() };
    entry.perDay += unitsPerDay;
    if (from !== undefined) entry.from.add(from);
    this.made.set(typeId, entry);
  }

  haul(from: FlowEnd, to: FlowEnd, typeId: number, unitsPerDay: number): void {
    if (from === to || unitsPerDay <= EPSILON) return;
    const key = `${from}>${to}:${typeId}`;
    const leg = this.legs.get(key) ?? { from, to, typeId, unitsPerDay: 0 };
    leg.unitsPerDay += unitsPerDay;
    this.legs.set(key, leg);
  }

  tables(
    basis: GoalTables['basis'],
    perDay: number,
    haulDays: number,
    jumps: JumpsFn | undefined,
    pi: PiData
  ): GoalTables {
    const legs = [...this.legs.values()]
      .map((leg): HaulLeg => ({
        ...leg,
        m3PerTrip: leg.unitsPerDay * volumeOf(leg.typeId, pi) * haulDays,
        jumps: legJumps(leg.from, leg.to, jumps),
      }))
      .sort((a, b) => Number(a.to === 'hub') - Number(b.to === 'hub') || b.m3PerTrip - a.m3PerTrip);
    const needs = [...this.made]
      .map(([typeId, entry]): NeedRow => ({
        typeId,
        tier: piTier(typeId, pi),
        perDay: entry.perDay,
        factories: factoriesFor(typeId, entry.perDay / HOURS_PER_DAY, pi),
        planetIds: [...entry.from]
          .filter((end): end is number => end !== 'hub')
          .sort((a, b) => a - b),
        bought: entry.from.has('hub'),
      }))
      .sort((a, b) => b.tier - a.tier || a.typeId - b.typeId);
    return { basis, perDay, legs, needs, m3PerTrip: legs.reduce((sum, l) => sum + l.m3PerTrip, 0) };
  }
}

export function runningLedger(args: {
  typeId: number;
  perDay: number;
  makers: readonly Source[];
  sourcesOf: (planetId: number, typeId: number) => readonly Source[];
  makes: (planetId: number, typeId: number) => boolean;
  pi: PiData;
}): Ledger {
  const { makers, sourcesOf, makes, pi } = args;
  const ledger = new Ledger();
  const make = (planetId: number, typeId: number, units: number) => {
    ledger.need(typeId, units, planetId);
    const schematic = pi.schematics[String(typeId)];
    for (const input of schematic?.inputs ?? []) {
      feed(planetId, input.typeID, (units * input.quantity) / schematic.quantity);
    }
  };
  const feed = (planetId: number, typeId: number, units: number) => {
    const routed = sourcesOf(planetId, typeId);
    const supply = routed.reduce((sum, source) => sum + source.unitsPerDay, 0);
    const local = makes(planetId, typeId);
    const hauled = Math.min(units, supply);
    for (const source of routed) {
      const part = (hauled * source.unitsPerDay) / supply;
      if (source.from === 'hub') continue;
      ledger.haul(source.from, planetId, typeId, part);
      make(source.from, typeId, part);
    }
    const rest = units - hauled;
    if (rest <= units * EPSILON) return;
    if (local) make(planetId, typeId, rest);
    else {
      ledger.need(typeId, rest, 'hub');
      ledger.haul('hub', planetId, typeId, rest);
    }
  };
  const total = makers.reduce((sum, maker) => sum + maker.unitsPerDay, 0);
  for (const maker of makers) {
    if (maker.from === 'hub' || maker.unitsPerDay <= EPSILON) continue;
    const units = (args.perDay * maker.unitsPerDay) / total;
    make(maker.from, args.typeId, units);
    ledger.haul(maker.from, 'hub', args.typeId, units);
  }
  return ledger;
}

export function planLedger(goal: Goal, plan: GoalPlan, perDay: number, pi: PiData): Ledger {
  const ledger = new Ledger();
  const resolved = plan.goals.find((each) => each.typeId === goal.typeId) ?? goal;
  const { made, bought } = chainRates({ ...resolved, unitsPerDay: perDay }, pi);
  const host = plan.factoryHost?.planetId ?? null;
  const high = piTier(goal.typeId, pi) >= 2;
  const extractorsOf = (p0: number) =>
    plan.assignments.filter((a) => a.slots.some((slot) => slot.p0TypeId === p0));
  const spare = new Set(
    plan.assignments.filter((a) => a.role === 'baseline').map((a) => a.planetId)
  );
  const rankOf = (end: FlowEnd) => (end === 'hub' ? 2 : Number(spare.has(end)));

  for (const [typeId, perHour] of bought) {
    ledger.need(typeId, perHour * HOURS_PER_DAY, 'hub');
    if (host !== null && typeId !== goal.typeId) {
      ledger.haul('hub', host, typeId, perHour * HOURS_PER_DAY);
    }
  }
  for (const [typeId, perHour] of made) {
    const units = perHour * HOURS_PER_DAY;
    const tier = piTier(typeId, pi);
    if (tier >= 2) {
      ledger.need(typeId, units, host ?? undefined);
      continue;
    }
    if (tier === 0) {
      ledger.need(typeId, units);
      for (const a of extractorsOf(typeId)) ledger.need(typeId, 0, a.planetId);
      continue;
    }
    const to: FlowEnd = high && host !== null ? host : 'hub';
    const flows = plan.flows
      .filter((flow) => flow.typeId === typeId && flow.to === to)
      .sort((x, y) => rankOf(x.from) - rankOf(y.from));
    if (high) {
      const total = flows.reduce((sum, flow) => sum + flow.unitsPerHour, 0);
      for (const flow of flows) {
        const part = (units * flow.unitsPerHour) / total;
        ledger.need(typeId, part, flow.from);
        ledger.haul(flow.from, to, typeId, part);
      }
      if (flows.length === 0) ledger.need(typeId, units);
      continue;
    }
    let left = units;
    for (const flow of flows) {
      const part = Math.min(left, flow.unitsPerHour * HOURS_PER_DAY);
      if (part <= EPSILON) continue;
      ledger.need(typeId, part, flow.from);
      ledger.haul(flow.from, 'hub', typeId, part);
      left -= part;
    }
    if (left > units * EPSILON) ledger.need(typeId, left);
  }
  if (high && host !== null) {
    ledger.haul(host, 'hub', goal.typeId, (made.get(goal.typeId) ?? 0) * HOURS_PER_DAY);
  }
  return ledger;
}

export function needsLedger(goal: Goal, makes: RunningSetup['makes'], pi: PiData): Ledger {
  const ledger = new Ledger();
  for (const [typeId, perHour] of chainRates(goal, pi).made) {
    ledger.need(typeId, perHour * HOURS_PER_DAY);
    for (const planetId of planetsMaking(typeId, makes)) ledger.need(typeId, 0, planetId);
  }
  return ledger;
}
