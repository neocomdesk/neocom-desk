import type { CharacterAcceleratorRecord, WhatIfImplantSelection } from '@/db';
import { isLegalAttributeSheet, BASE_ATTRIBUTE_TOTAL } from '@/engine/attributeBaseline';
import { isAcceleratorLive } from '@/engine/accelerator';
import { ATTRIBUTE_NAMES } from '@/engine/optimizer';
import type { Attributes, MarkerSetup } from '@/engine/types';
import { DAY_MS } from '@/lib/age';
import { setRemapMarkerAttributes, type SkillPlanEditable } from '../skillPlanEdit';

export interface SimDraft {
  attributes: Attributes;
  implants: Attributes;
  bonus: number;
  days: number;
}

export interface SimChange {
  patch: Partial<SkillPlanEditable> & { whatIfImplants?: WhatIfImplantSelection };
  accelerator?: { bonus: number; expiresAt: number };
}

export const DEFAULT_ACCELERATOR_DAYS = 7;

export function attributesOf(from: Partial<Attributes>): Attributes {
  return Object.fromEntries(ATTRIBUTE_NAMES.map((n) => [n, from[n] ?? 0])) as Attributes;
}

export function sameAttributes(a: Attributes, b: Attributes): boolean {
  return ATTRIBUTE_NAMES.every((n) => a[n] === b[n]);
}

export function pointsLeft(attributes: Attributes): number {
  return BASE_ATTRIBUTE_TOTAL - ATTRIBUTE_NAMES.reduce((sum, n) => sum + attributes[n], 0);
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
  };
}

export function markerDraft(setup: MarkerSetup, planImplants: Attributes): SimDraft {
  return {
    attributes: attributesOf(setup),
    implants: setup.implants ?? planImplants,
    bonus: setup.accelerator?.bonus ?? 0,
    days: setup.accelerator?.days ?? DEFAULT_ACCELERATOR_DAYS,
  };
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

export function simulationChange(
  plan: SkillPlanEditable,
  scope: number | null,
  draft: SimDraft,
  initial: SimDraft,
  planImplants: Attributes,
  nowMs: number
): SimChange {
  if (scope !== null) {
    const setup: MarkerSetup = {
      ...draft.attributes,
      ...(sameAttributes(draft.implants, planImplants) ? {} : { implants: draft.implants }),
      ...(draft.bonus > 0 ? { accelerator: { bonus: draft.bonus, days: draft.days } } : {}),
    };
    return { patch: setRemapMarkerAttributes(plan, scope, setup) };
  }
  const changed = draftChanges(draft, initial);
  return {
    patch: {
      ...(changed.implants ? { whatIfImplants: { kind: 'custom', bonuses: draft.implants } } : {}),
      ...(changed.remapped ? { markers: [0], markerAttributes: [draft.attributes] } : {}),
    },
    ...(changed.accelerator
      ? { accelerator: { bonus: draft.bonus, expiresAt: nowMs + draft.days * DAY_MS } }
      : {}),
  };
}
