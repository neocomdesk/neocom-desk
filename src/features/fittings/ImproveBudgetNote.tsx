import { Trans, useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { textActionClassName } from '@/components/ui/textActionClassName';
import { budgetNoteOf } from './improveBudgetNoteKind';
import type { ImproveSettings } from './improveSettings';

interface Props {
  id: string;
  budget: NonNullable<ImproveSettings['budget']>;
  iskBudget: number | null;
}

export function ImproveBudgetNote({ id, budget, iskBudget }: Props) {
  const { t } = useTranslation();
  const { source, suggested, fitPrice, partlyPriced, reset } = budget;
  const note = budgetNoteOf(budget);
  const resettable = source !== 'suggested' && suggested !== null && suggested !== iskBudget;
  return (
    <>
      {note !== null && (
        <p id={id} className="text-text-dim text-xs">
          {note === 'suggested' ? (
            <>
              <Trans
                t={t}
                i18nKey="fittings.improve.budgetNote.suggested"
                components={{
                  price: <IskAmount value={fitPrice!} decimals={0} />,
                  room: <IskAmount value={suggested! - fitPrice!} decimals={0} />,
                }}
              />
              {partlyPriced && ` ${t('fittings.improve.budgetNote.partlyPriced')}`}
            </>
          ) : (
            t(`fittings.improve.budgetNote.${note}`)
          )}
        </p>
      )}
      {resettable && (
        <button type="button" className={textActionClassName()} onClick={reset}>
          {t('fittings.improve.budgetNote.reset')}
        </button>
      )}
    </>
  );
}
