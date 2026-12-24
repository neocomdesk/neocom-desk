import { useMemo } from 'react';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { plannerColonies } from '../goalPlannerModel';
import { usePiAdviceInputs } from '../usePiAdviceInputs';
import { usePiSnapshot } from '../usePiSnapshot';
import { customsSummary } from './customsSummary';
import { PriceLine } from './PriceLine';

const NONE_OFF: ReadonlySet<number> = new Set();

export function PlanPriceLine({
  characterId,
  onCustoms,
}: {
  characterId: number;
  onCustoms: () => void;
}) {
  const { snapshot } = usePiSnapshot(characterId);
  const inputs = usePiAdviceInputs(snapshot, characterId, 'isk');
  const input = inputs.status === 'loading' ? null : inputs.input;
  const visitor = characterId === VISITOR_OWNER_ID;
  const customs = useMemo(() => {
    if (visitor) return customsSummary([], null);
    if (!input) return null;
    const rows = plannerColonies(input.snapshot, { ...input.prefs, disabled: NONE_OFF });
    return customsSummary(
      rows.filter((row) => row.advice !== null),
      input.snapshot.customsSkill
    );
  }, [input, visitor]);
  if (!customs) return null;
  const colonies = snapshot?.colonies ?? [];
  return (
    <PriceLine
      customs={customs}
      colonySystemIds={colonies.map((colony) => colony.solar_system_id)}
      onCustoms={!visitor && colonies.length > 0 ? onCustoms : undefined}
    />
  );
}
