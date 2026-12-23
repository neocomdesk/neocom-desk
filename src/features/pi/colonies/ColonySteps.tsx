import { useTranslation } from 'react-i18next';
import { Checkbox, textActionClassName } from '@/components/ui';
import { cx } from '@/lib/cx';
import type { ColonyRowModel, ColonyStep } from './coloniesView';
import { stepText, worthText, type ColonyNames } from './colonyPageText';
import { setIdleExpected } from './idleExpectedPref';

export function ColonySteps({
  row,
  nowMs,
  names,
  onToggleStep,
}: {
  row: ColonyRowModel;
  nowMs: number;
  names: ColonyNames;
  onToggleStep: (step: ColonyStep) => void;
}) {
  const { t } = useTranslation();
  if (row.steps.length === 0) return null;
  return (
    <ul className="space-y-1.5">
      {row.steps.map((step) => (
        <li key={step.id} className="flex flex-wrap items-center gap-x-3">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm touch:min-h-9">
            <Checkbox checked={step.done} onChange={() => onToggleStep(step)} />
            <span className={cx('min-w-0 flex-1', step.done && 'text-text-dim')}>
              {stepText(step, nowMs, names, t)}
            </span>
            {step.worth && (
              <span className="shrink-0 text-xs text-success tabular-nums">
                {worthText(step.worth, t)}
              </span>
            )}
          </label>
          {step.idleMark && (
            <button
              type="button"
              className={textActionClassName()}
              onClick={() =>
                setIdleExpected(row.key, step.idleMark === 'markable' ? row.idleFactories : null)
              }
            >
              {t(
                step.idleMark === 'markable'
                  ? 'piColonies.expanded.markExpected'
                  : 'piColonies.expanded.unmarkExpected'
              )}
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
