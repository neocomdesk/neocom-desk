import { useTranslation } from 'react-i18next';
import { Caret } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { CARET_SLOT } from './rowChrome';

export interface RunToggle {
  expanded: boolean;
  onToggle: () => void;
}

export function RunCaret({ name, run }: { name: string; run: RunToggle | undefined }) {
  const { t } = useTranslation();
  if (!run) return <span aria-hidden="true" className={CARET_SLOT} />;
  return (
    <button
      type="button"
      aria-expanded={run.expanded}
      aria-label={t('plans.levelsToggle', { name })}
      onClick={run.onToggle}
      className={cx(CARET_SLOT, 'rounded-xs', interactiveClassName, focusRingClassName)}
    >
      <Caret expanded={run.expanded} />
    </button>
  );
}
