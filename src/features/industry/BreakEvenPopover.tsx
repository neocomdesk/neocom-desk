import { useTranslation } from 'react-i18next';
import { IconButton, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import * as Icon from '@/components/ui/icons';
import type { BuildResult } from '@/engine/industry/types';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import type { BreakdownContext } from './CalculationBreakdown';
import { formatPercent } from './format';
import { MinListingPrice } from './MinListingPrice';
import { brokerMinimumApplies, planFeeRates } from './planFeeRates';

export function BreakEvenPopover({
  result,
  breakEvenPrice,
  context,
}: {
  result: BuildResult;
  breakEvenPrice: number | null;
  context: BreakdownContext;
}) {
  const { t } = useTranslation();
  const label = t('common.aboutLabel', { label: t('industry.hero.breakEven') });
  const forgone = context.forgone ?? 0;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <IconButton
          size="sm"
          variant="plain"
          icon={<Icon.Info size={Icon.ICON_SIZE.sm} />}
          label={label}
          tooltip={t('industry.breakEvenPriceTooltip')}
        />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={label}
        className="flex w-[min(22rem,calc(100vw-1rem))] flex-col gap-3 p-3 text-xs"
      >
        {breakEvenPrice !== null && context.productQuantity !== null && (
          <div className="space-y-1">
            <h3 className={eyebrowClassName}>{t('industry.hero.breakEven')}</h3>
            <p className="text-text-dim tabular-nums">
              {t('industry.breakdown.breakEvenFormula', {
                total: formatIsk(result.totalCost + forgone),
                quantity: formatCount(context.productQuantity),
                feePct: formatPercent(planFeeRates(context).totalPct),
                breakEven: formatIsk(breakEvenPrice),
              })}
            </p>
            {forgone !== 0 && (
              <p className="text-text-dim">
                {t('industry.breakdown.breakEvenSellValue', { forgone: formatIsk(forgone) })}
              </p>
            )}
            {brokerMinimumApplies(breakEvenPrice * context.productQuantity, context) && (
              <p className="text-text-dim">{t('industry.breakdown.brokerMinimum')}</p>
            )}
          </div>
        )}
        <section className="space-y-2 border-t border-line pt-3">
          <h3 className={eyebrowClassName}>{t('industry.listingPrice.title')}</h3>
          <MinListingPrice
            totalCost={
              context.costsIncomplete || result.unpricedMaterials.length > 0
                ? null
                : result.totalCost + forgone
            }
            quantity={context.productQuantity ?? 0}
            accountingLevel={context.accountingLevel}
            brokerRelationsLevel={context.brokerRelationsLevel}
            standing={context.standing}
            hubName={context.hubName}
            hubSellPrice={context.hubSellPrice ?? null}
          />
        </section>
      </PopoverContent>
    </Popover>
  );
}
