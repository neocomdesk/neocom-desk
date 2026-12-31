import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Caret, IskAmount, textActionClassName } from '@/components/ui';
import { focusRingClassName, interactiveClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { MaterialSourcingMap } from '@/engine/industry/types';
import { cx } from '@/lib/cx';
import { formatIskCompact } from '@/lib/isk';
import { errandSubtotal, type MaterialErrand } from './materialErrands';
import { isBuilt } from './materialRow';
import { ERRAND_GLYPH, ERRAND_LABEL_KEY, ERRAND_TONE } from './materialsTableStyle';
import type { MaterialTableRow } from './subBuildPlan';

interface MaterialsSectionHeadingProps {
  id: string;
  errand: MaterialErrand;
  rows: readonly MaterialTableRow[];
  asRows: boolean;
  nameFor: (typeID: number) => string;
  sourcing: MaterialSourcingMap | undefined;
  pricesReady: boolean;
  savingsOf: (material: MaterialTableRow) => number | null;
  canToggle: (typeID: number) => boolean;
  onBuildAll?: (typeIDs: readonly number[]) => void;
  useAll: ReactNode;
  haveOpen: boolean;
  onToggleHave: () => void;
  ownedSellNet: number | null | undefined;
}

export function MaterialsSectionHeading({
  id,
  errand,
  rows,
  asRows,
  nameFor,
  sourcing,
  pricesReady,
  savingsOf,
  canToggle,
  onBuildAll,
  useAll,
  haveOpen,
  onToggleHave,
  ownedSellNet,
}: MaterialsSectionHeadingProps) {
  const { t } = useTranslation();
  const Glyph = ERRAND_GLYPH[errand];
  const totalSavings = (of: readonly MaterialTableRow[]) =>
    of.reduce((sum, row) => sum + (savingsOf(row) ?? 0), 0);
  const subtotal =
    errand === 'toBuy' || errand === 'blueprint'
      ? errandSubtotal(rows, sourcing, pricesReady)
      : null;
  const saved = errand === 'building' ? totalSavings(rows) : 0;
  const cheaperBuilt =
    errand === 'toBuy'
      ? rows.filter((row) => !isBuilt(row) && savingsOf(row) !== null && canToggle(row.typeID))
      : [];
  const title = (
    <span className="inline-flex items-center gap-1.5">
      {Glyph && <Glyph size={Icon.ICON_SIZE.sm} aria-hidden="true" />}
      {t('industry.errands.heading', {
        section: t(ERRAND_LABEL_KEY[errand]),
        count: rows.length,
      })}
    </span>
  );
  return (
    <div
      className={cx(
        'flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line px-2 py-1.5',
        !asRows && 'bg-panel-2'
      )}
    >
      <h3
        id={id}
        className={cx(
          'text-[0.6875rem] font-semibold tracking-widest uppercase',
          ERRAND_TONE[errand]
        )}
      >
        {errand === 'have' ? (
          <button
            type="button"
            aria-expanded={haveOpen}
            onClick={onToggleHave}
            className={cx(
              'inline-flex min-h-9 items-center gap-1 rounded-xs uppercase hover:text-text md:min-h-0',
              interactiveClassName,
              focusRingClassName
            )}
          >
            <Caret expanded={haveOpen} />
            {title}
          </button>
        ) : (
          title
        )}
      </h3>
      {asRows && <span aria-hidden="true" className="order-last basis-full" />}
      {errand === 'toBuy' && useAll}
      {cheaperBuilt.length >= 2 && onBuildAll && (
        <button
          type="button"
          className={textActionClassName('max-lg:order-last')}
          onClick={() => onBuildAll(cheaperBuilt.map((row) => row.typeID))}
        >
          {t('industry.errands.buildCheaper', {
            count: cheaperBuilt.length,
            amount: formatIskCompact(totalSavings(cheaperBuilt)),
          })}
        </button>
      )}
      {errand === 'have' && ownedSellNet != null && ownedSellNet > 0 && (
        <span className="ml-auto text-[0.6875rem] text-text-dim tabular-nums">
          {t('industry.errands.haveSellsFor', { amount: formatIskCompact(ownedSellNet) })}
        </span>
      )}
      {saved > 0 && (
        <span className="ml-auto text-[0.6875rem] font-semibold text-success tabular-nums">
          {t('industry.errands.saves', { amount: formatIskCompact(saved) })}
        </span>
      )}
      {errand === 'have' && !haveOpen ? (
        <span className="min-w-0 truncate text-[0.6875rem] text-text-dim">
          {rows.map((row) => nameFor(row.typeID)).join(', ')}
        </span>
      ) : (
        subtotal && (
          <span className="ml-auto flex items-baseline gap-2 text-xs font-semibold tabular-nums">
            {subtotal.unpricedCount > 0 && (
              <span className="text-[0.6875rem] font-normal text-warning">
                {t('industry.errands.unpricedCount', { count: subtotal.unpricedCount })}
              </span>
            )}
            <IskAmount value={subtotal.total} decimals={0} />
          </span>
        )
      )}
    </div>
  );
}
