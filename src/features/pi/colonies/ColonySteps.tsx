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
  return (
    <ul>
      {row.steps.map((step) => {
        const { text, detail } = stepText(step, nowMs, names, t);
        return (
          <li key={step.id} className="py-1">
            <label className="flex cursor-pointer items-start gap-2 text-sm leading-5 touch:min-h-9">
              <Checkbox
                className="mt-0.5"
                checked={step.done}
                onChange={() => onToggleStep(step)}
              />
              <span className={cx('min-w-0 flex-1', step.done && 'text-text-dim')}>
                <span className="flex items-start justify-between gap-2">
                  <span className="min-w-0">{text}</span>{' '}
                  {step.worth && (
                    <span className="shrink-0 text-xs leading-5 text-success tabular-nums">
                      {worthText(step.worth, t)}
                    </span>
                  )}
                </span>{' '}
                {detail && <span className="block text-xs text-text-dim">{detail}</span>}
              </span>
            </label>
            {step.idleMark && (
              <button
                type="button"
                className={cx(textActionClassName(), 'ml-6')}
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
        );
      })}
    </ul>
  );
}
