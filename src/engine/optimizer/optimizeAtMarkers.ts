import {
  aggregateSpByPair,
  bestAttributesForPairs,
  type BoosterContext,
} from '@/engine/optimizer/bestAttributes';
import type { PlaceRemapsResult, RemapSegment } from '@/engine/optimizer/placeRemaps';
import { computeSchedule, type AttributeSegment } from '@/engine/schedule';
import type {
  Attributes,
  CloneState,
  EngineSkill,
  Implants,
  PlanStep,
  MarkerSetup,
  ScheduledStep,
} from '@/engine/types';

export interface OptimizeAtMarkersOptions {
  markers: readonly number[];
  currentAttributes: Attributes;
  implants?: Implants;
  booster?: BoosterContext;
  manualAttributes?: readonly (MarkerSetup | null)[];
  cloneState?: CloneState;
}

export function optimizeAtMarkers(
  steps: readonly PlanStep[],
  skills: ReadonlyMap<number, EngineSkill>,
  options: OptimizeAtMarkersOptions
): PlaceRemapsResult {
  const {
    markers,
    currentAttributes,
    implants = {},
    booster,
    manualAttributes,
    cloneState,
  } = options;

  if (steps.length === 0) {
    return { segments: [], totalSeconds: 0, currentSeconds: 0, savingsSeconds: 0 };
  }

  const liveBoosters =
    booster?.boosters.filter((b) => b.expiresAt.getTime() > booster.startDate.getTime()) ?? [];
  const startDate = booster?.startDate ?? new Date(0);

  const run = (segments: readonly AttributeSegment[]) =>
    computeSchedule(
      steps,
      {
        attributes: currentAttributes,
        implants,
        boosters: liveBoosters,
        startDate,
        cloneState,
        segments,
      },
      skills
    );
  const secondsBetween = (scheduled: readonly ScheduledStep[], start: number, end: number) =>
    scheduled.slice(start, end).reduce((acc, s) => acc + s.seconds, 0);

  const cuts = [...new Set(markers.map((m) => Math.min(steps.length, Math.max(0, m))))].sort(
    (a, b) => a - b
  );

  const manualByStep = new Map<number, MarkerSetup | null>();
  markers.forEach((m, i) => {
    const clamped = Math.min(steps.length, Math.max(0, m));
    if (!manualByStep.has(clamped)) manualByStep.set(clamped, manualAttributes?.[i] ?? null);
  });

  const planned: Omit<RemapSegment, 'seconds'>[] = [];

  const firstCut = cuts[0] ?? steps.length;
  if (firstCut > 0) {
    planned.push({
      startIndex: 0,
      endIndex: firstCut - 1,
      attributes: { ...currentAttributes },
      remap: false,
    });
  }

  let pluggedIn: Implants = implants;
  cuts.forEach((start, i) => {
    const end = cuts[i + 1] ?? steps.length;
    if (start >= end) return;
    const override = manualByStep.get(start) ?? null;
    pluggedIn = override?.implants ?? pluggedIn;
    const attributes =
      override ??
      bestAttributesForPairs(aggregateSpByPair(steps.slice(start, end), skills), pluggedIn)
        .attributes;
    planned.push({ startIndex: start, endIndex: end - 1, attributes, remap: true });
  });

  const scheduled = run(planned);
  const segments: RemapSegment[] = planned.map((segment) => ({
    ...segment,
    seconds: secondsBetween(scheduled, segment.startIndex, segment.endIndex + 1),
  }));
  const currentSeconds = secondsBetween(run([]), 0, steps.length);
  const totalSeconds = segments.reduce((acc, s) => acc + s.seconds, 0);
  return {
    segments,
    totalSeconds,
    currentSeconds,
    savingsSeconds: currentSeconds - totalSeconds,
  };
}
