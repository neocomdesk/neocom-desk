import type { CharacterAcceleratorRecord, WhatIfImplantSelection } from '@/db';
import { BASE_ATTRIBUTE_TOTAL, isLegalAttributeSheet } from '@/engine/attributeBaseline';
import { isAcceleratorLive } from '@/engine/accelerator';
import { sum } from '@/engine/math';
import {
  ATTRIBUTE_NAMES,
  bestAttributes,
  sameAttributes,
  uniformAttributes,
} from '@/engine/optimizer/bestAttributes';
import type {
  Attributes,
  CloneState,
  EngineSkill,
  MarkerSetup,
  ScheduledStep,
} from '@/engine/types';
import { DAY_MS } from '@/lib/age';
import { acceleratorBoosters } from '../planBooster';
import { alignedMarkerAttributes, type SkillPlanEditable } from '../skillPlanEdit';

export interface SimDraft {
  attributes: Attributes;
  implants: Attributes;
  bonus: number;
  days: number;
  expiresAt?: number;
}

export interface SimChange {
  patch: Partial<SkillPlanEditable> & { whatIfImplants?: WhatIfImplantSelection };
  accelerator?: { bonus: number; expiresAt: number };
}

export const DEFAULT_ACCELERATOR_DAYS = 7;

export function attributesOf(from: Partial<Attributes>): Attributes {
  return { ...uniformAttributes(0), ...pickAttributes(from) };
}

function pickAttributes(from: Partial<Attributes>): Partial<Attributes> {
  return Object.fromEntries(
    ATTRIBUTE_NAMES.flatMap((name) => (from[name] === undefined ? [] : [[name, from[name]]]))
  );
}

export function pointsLeft(attributes: Attributes): number {
  return BASE_ATTRIBUTE_TOTAL - sum(ATTRIBUTE_NAMES.map((name) => attributes[name]));
}

export function wholePlanDraft(
  attributes: Attributes,
  implants: Attributes,
  accelerator: CharacterAcceleratorRecord | null | undefined,
  nowMs: number
): SimDraft {
  const running = isAcceleratorLive(accelerator, nowMs) ? accelerator : null;
  return {
    attributes: attributesOf(attributes),
    implants,
    bonus: running?.bonus ?? 0,
    days: running ? Math.ceil((running.expiresAt - nowMs) / DAY_MS) : DEFAULT_ACCELERATOR_DAYS,
    ...(running ? { expiresAt: running.expiresAt } : {}),
  };
}

export function markerDraft(setup: MarkerSetup, inheritedImplants: Attributes): SimDraft {
  return {
    attributes: attributesOf(setup),
    implants: setup.implants ?? inheritedImplants,
    bonus: setup.accelerator?.bonus ?? 0,
    days: setup.accelerator?.days ?? DEFAULT_ACCELERATOR_DAYS,
  };
}

export function implantsBefore(
  setups: readonly (MarkerSetup | null)[],
  markerIndex: number,
  planImplants: Attributes
): Attributes {
  for (let i = markerIndex - 1; i >= 0; i--) {
    const own = setups[i]?.implants;
    if (own) return own;
  }
  return planImplants;
}

export function draftChanges(draft: SimDraft, initial: SimDraft) {
  const remapped = !sameAttributes(draft.attributes, initial.attributes);
  const implants = !sameAttributes(draft.implants, initial.implants);
  const accelerator =
    draft.bonus !== initial.bonus || (draft.bonus > 0 && draft.days !== initial.days);
  return { remapped, implants, accelerator, any: remapped || implants || accelerator };
}

export function canApply(draft: SimDraft, initial: SimDraft, scope: number | null): boolean {
  const changed = draftChanges(draft, initial);
  if (!changed.any) return false;
  return scope === null && !changed.remapped ? true : isLegalAttributeSheet(draft.attributes);
}

function withoutOverridden(
  setups: readonly (MarkerSetup | null)[],
  changed: { implants: boolean; accelerator: boolean }
): (MarkerSetup | null)[] {
  return setups.map((setup) => {
    if (!setup) return null;
    const next = { ...setup };
    if (changed.implants) delete next.implants;
    if (changed.accelerator) delete next.accelerator;
    return next;
  });
}

export function simulationChange(
  plan: SkillPlanEditable,
  scope: number | null,
  draft: SimDraft,
  initial: SimDraft,
  inheritedImplants: Attributes,
  nowMs: number
): SimChange {
  if (scope !== null) {
    const setups = alignedMarkerAttributes(plan);
    setups[scope] = {
      ...draft.attributes,
      ...(sameAttributes(draft.implants, inheritedImplants) ? {} : { implants: draft.implants }),
      ...(draft.bonus > 0 ? { accelerator: { bonus: draft.bonus, days: draft.days } } : {}),
    };
    return { patch: { markerAttributes: setups } };
  }
  const changed = draftChanges(draft, initial);
  const setups = alignedMarkerAttributes(plan);
  const overrides =
    (changed.implants || changed.accelerator) && setups.some((s) => s?.implants || s?.accelerator);
  const expiresAt =
    draft.days === initial.days && initial.expiresAt
      ? initial.expiresAt
      : nowMs + draft.days * DAY_MS;
  return {
    patch: {
      ...(changed.implants ? { whatIfImplants: { kind: 'custom', bonuses: draft.implants } } : {}),
      ...(changed.remapped
        ? { markers: [0], markerAttributes: [draft.attributes] }
        : overrides
          ? { markerAttributes: withoutOverridden(setups, changed) }
          : {}),
    },
    ...(changed.accelerator ? { accelerator: { bonus: draft.bonus, expiresAt } } : {}),
  };
}

export interface Section {
  from: number;
  to: number;
}

export function planSections(markerSteps: readonly number[], stepCount: number): Section[] {
  const cuts = [0, ...markerSteps, stepCount];
  return cuts.slice(0, -1).map((from, i) => ({ from, to: cuts[i + 1] }));
}

export function scopeForMarker(markerSteps: readonly number[], markerIndex: number): number {
  return markerSteps.indexOf(markerSteps[markerIndex]);
}

export function markerScopes(
  markerSteps: readonly number[],
  stepCount: number,
  opened: number | null
): number[] {
  return markerSteps.flatMap((step, i) =>
    i === opened || (step < stepCount && scopeForMarker(markerSteps, i) === i) ? [i] : []
  );
}

export function sectionSeconds(steps: readonly ScheduledStep[], { from, to }: Section): number {
  return sum(steps.slice(from, to).map((s) => s.seconds));
}

export function skillChanges(
  now: readonly ScheduledStep[],
  next: readonly ScheduledStep[]
): { skillTypeID: number; now: number; next: number }[] {
  const rows = new Map<number, { skillTypeID: number; now: number; next: number }>();
  now.forEach((step, i) => {
    const row = rows.get(step.skillTypeID) ?? { skillTypeID: step.skillTypeID, now: 0, next: 0 };
    row.now += step.seconds;
    row.next += next[i]?.seconds ?? 0;
    rows.set(step.skillTypeID, row);
  });
  return [...rows.values()].sort((a, b) => Math.abs(b.next - b.now) - Math.abs(a.next - a.now));
}

export function bestRemapFor(
  steps: readonly ScheduledStep[],
  section: Section,
  skills: ReadonlyMap<number, EngineSkill>,
  draft: SimDraft,
  planStart: Date,
  cloneState: CloneState
): Attributes {
  const before = sectionSeconds(steps, { from: 0, to: section.from });
  const startDate = new Date(planStart.getTime() + before * 1000);
  const boosters =
    draft.bonus > 0
      ? acceleratorBoosters({
          bonus: draft.bonus,
          expiresAt: startDate.getTime() + draft.days * DAY_MS,
        })
      : [];
  return bestAttributes(
    steps.slice(section.from, section.to),
    skills,
    draft.implants,
    boosters.length > 0 ? { startDate, boosters } : undefined,
    cloneState
  ).attributes;
}
