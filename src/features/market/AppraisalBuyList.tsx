import { useTranslation } from 'react-i18next';
import { Button, LiveNote, Panel, Spinner } from '@/components/ui';
import type { BuyEstimate } from '@/engine/market/appraisalFittings';
import { formatIsk } from '@/lib/isk';
import type { BuyListState } from './useFittingsBuyList';

interface AppraisalBuyListProps {
  state: BuyListState;
  estimate: BuyEstimate;
  hulls: number;
  fits: number;
  basis: string;
  unresolved: number;
  unavailable: readonly string[];
  copiedCount: number | null;
  onCopy: () => void;
  onRetry: () => void;
  onFullList: () => void;
}

export function AppraisalBuyList({
  state,
  estimate,
  hulls,
  fits,
  basis,
  unresolved,
  unavailable,
  copiedCount,
  onCopy,
  onRetry,
  onFullList,
}: AppraisalBuyListProps) {
  const { t } = useTranslation();
  const covered = estimate.types === 0 && unresolved === 0;
  const noPrices = estimate.types > 0 && estimate.unpriced === estimate.types;
  return (
    <Panel title={t('market.appraisal.fittings.toBuy')}>
      {state === 'loading' ? (
        <Spinner label={t('common.loading')} size="sm" showLabel />
      ) : state === 'stale' ? (
        <p role="status" className="text-xs text-warning">
          {t('market.appraisal.fittings.stale')}
        </p>
      ) : state === 'ownedLoading' ? (
        <Spinner label={t('market.appraisal.fittings.readingAssets')} size="sm" showLabel />
      ) : state === 'ownedFailed' ? (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-xs text-warning">
            {t('market.appraisal.fittings.assetsFailed')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
            <Button size="sm" onClick={onFullList}>
              {t('market.appraisal.fittings.fullList')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-base font-semibold tabular-nums">
                {covered
                  ? t('market.appraisal.fittings.nothing')
                  : noPrices
                    ? t('market.appraisal.fittings.noPrice')
                    : `${formatIsk(estimate.total)} ISK`}
              </span>
              <span className="text-xs text-text-dim">
                {t('market.appraisal.fittings.types', { count: estimate.types })}
              </span>
            </p>
            <p className="text-[0.6875rem] text-text-dim">
              {t('market.appraisal.fittings.requested', {
                hulls: t('market.appraisal.fittings.hulls', { count: hulls }),
                fits: t('market.appraisal.fittings.fits', { count: fits }),
              })}
            </p>
            <p className="text-[0.6875rem] text-text-dim">{basis}</p>
            {estimate.unpriced > 0 && (
              <p className="text-[0.6875rem] text-warning">
                {t('market.appraisal.fittings.partial', { count: estimate.unpriced })}
              </p>
            )}
            {unresolved > 0 && (
              <p className="text-[0.6875rem] text-warning">
                {t('market.appraisal.fittings.unresolved', { count: unresolved })}
              </p>
            )}
            {unavailable.length > 0 && (
              <p className="text-[0.6875rem] text-warning">
                {t('market.appraisal.fittings.partialAssets', { names: unavailable.join(', ') })}
              </p>
            )}
          </div>
          <div className="flex flex-col items-end gap-1 max-sm:w-full max-sm:items-stretch">
            <Button
              variant="primary"
              onClick={() => {
                if (estimate.types > 0) onCopy();
              }}
              aria-disabled={estimate.types === 0 || undefined}
            >
              {t('market.appraisal.fittings.copy')}
            </Button>
            {copiedCount !== null && (
              <LiveNote as="span" className="text-[0.6875rem] text-text-dim">
                {t('market.appraisal.copied', {
                  list: t('market.appraisal.copyList.multibuy'),
                  count: copiedCount,
                })}
              </LiveNote>
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
