import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { GoalPlannerSnapshot } from '../goalPlannerSnapshot';
import { CustomsSlideOver } from '../plan/CustomsSlideOver';
import { planNames } from '../plan/planNames';
import { useDisabledEdits } from '../plan/useDisabledEdits';
import { usePiAdviceInputs } from '../usePiAdviceInputs';
import { usePiSnapshot } from '../usePiSnapshot';

interface Props {
  characterId: number;
  disabled: number[];
  onDisabledChange: (ids: number[]) => void;
}

function LoadedCustoms({
  characterId,
  snapshot,
  disabled,
  onDisabledChange,
  onClose,
}: Props & { snapshot: GoalPlannerSnapshot; onClose: () => void }) {
  const { t } = useTranslation();
  const inputs = usePiAdviceInputs(snapshot, characterId, 'isk');
  const edits = useDisabledEdits(onDisabledChange);
  const page = useMemo(
    () => ({ characterId, names: planNames(snapshot, characterId, t) }),
    [characterId, snapshot, t]
  );
  return (
    <CustomsSlideOver
      input={inputs.status === 'loading' ? null : inputs.input}
      disabled={disabled}
      onDisabledChange={edits.change}
      page={page}
      onClose={() => {
        onClose();
        edits.keepOnClose();
      }}
    />
  );
}

export function CustomsHost({
  children,
  ...props
}: Props & { children: (openCustoms: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const { snapshot } = usePiSnapshot(props.characterId);
  return (
    <>
      {children(() => setOpen(true))}
      {open && snapshot && (
        <LoadedCustoms {...props} snapshot={snapshot} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
