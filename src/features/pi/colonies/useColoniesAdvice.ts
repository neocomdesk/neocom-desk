import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import type { PlanAdvice, PlanAdviceInput } from '../planAdviceModel';
import { useAdviceOf } from '../useAdviceOf';
import { usePiAdviceInputs } from '../usePiAdviceInputs';
import { usePiSnapshot } from '../usePiSnapshot';

export interface ColoniesAdviceState {
  snapshot: GoalPlannerSnapshot | null;
  advice: PlanAdvice | null;
  input: PlanAdviceInput | null;
  failed: boolean;
  adviceFailed: boolean;
  pricesFailed: boolean;
}

export function useColoniesAdvice(
  characterId: number | null,
  reloadKey: number
): ColoniesAdviceState {
  const { snapshot, failed } = usePiSnapshot(characterId, reloadKey);

  const inputs = usePiAdviceInputs(snapshot, characterId, 'isk', reloadKey);
  const input = inputs.status === 'loading' ? null : inputs.input;
  const built = useAdviceOf(input);
  const advice = built.status === 'ready' ? built.advice : null;

  return {
    snapshot,
    advice,
    input,
    adviceFailed: built.status === 'error',
    failed,
    pricesFailed: inputs.status === 'prices-failed',
  };
}
