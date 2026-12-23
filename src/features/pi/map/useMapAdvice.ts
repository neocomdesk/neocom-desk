import { useMemo } from 'react';
import type { PiData } from '@/sde/types';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import type { PlanAdvice, PlanAdviceInput } from '../planAdviceModel';
import { usePlanPreference } from '../planTicksPref';
import { useAdviceOf } from '../useAdviceOf';
import { useChainEstimates, type ChainEstimateOf } from '../useChainEstimates';
import { usePiAdviceInputs } from '../usePiAdviceInputs';
import { usePiSnapshot } from '../usePiSnapshot';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { buildMapGraph, type MapGraph } from './mapModel';

export interface MapAdviceReady {
  status: 'ready';
  characterId: number;
  graph: MapGraph;
  advice: PlanAdvice;
  input: PlanAdviceInput;
  snapshot: GoalPlannerSnapshot;
  esiFailed: { retry: () => void; retrying: boolean } | null;
  pricesFailed: boolean;
  chainOf: ChainEstimateOf;
  pi: PiData;
}

export type MapAdviceState = { status: 'loading' } | { status: 'failed' } | MapAdviceReady;

export function useMapAdvice(characterId: number): MapAdviceState {
  const { snapshot, failed, retrying, retry } = usePiSnapshot(characterId);

  const preference = usePlanPreference((state) => state.value);
  const preferenceHydrated = useHydratedStore(usePlanPreference);
  const inputs = usePiAdviceInputs(snapshot, characterId, preference);
  const input =
    (inputs.status === 'ready' || inputs.status === 'prices-failed') && preferenceHydrated
      ? (inputs.input ?? null)
      : null;
  const pi = snapshot?.pi ?? null;

  const graph = useMemo(() => (pi ? buildMapGraph(pi) : null), [pi]);
  const built = useAdviceOf(input);
  const chainOf = useChainEstimates(
    built.status === 'ready' && inputs.status === 'ready' ? built.advice.chainBasis : null,
    pi
  );

  if (failed || built.status === 'error') return { status: 'failed' };
  if (built.status === 'pending' || !input || !graph || !pi || !snapshot) {
    return { status: 'loading' };
  }
  return {
    status: 'ready',
    characterId,
    graph,
    advice: built.advice,
    input,
    snapshot,
    esiFailed: snapshot.fetchFailed ? { retry, retrying } : null,
    pricesFailed: inputs.status === 'prices-failed',
    chainOf,
    pi,
  };
}
