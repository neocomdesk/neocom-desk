import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, LiveNote, Panel, Spinner } from '@/components/ui';
import type { BuyEstimate } from '@/engine/market/appraisalFittings';
import { formatIsk } from '@/lib/isk';
import { useCopyFeedback } from '@/lib/useCopyFeedback';

import type { BuyListState } from './useFittingsBuyList';

const COPIED_FEEDBACK_MS = 2000;

interface AppraisalBuyListProps {
  state: BuyListState;
  estimate: BuyEstimate;
  hulls: number;
  fits: number;
  basis: string;
  unresolved: number;
  unavailable: readonly string[];
  requestedShown?: boolean;
  copying: boolean;
  onCopy: () => Promise<boolean>;
  onRetry: () => void;
  onFullList: () => void;
  grantNote?: ReactNode;
}

export function AppraisalBuyList({
  state,
  estimate,
  hulls,
  fits,
  basis,
  unresolved,
  unavailable,
  requestedShown = true,
  copying,
  onCopy,
  onRetry,
  onFullList,
  grantNote,
}: AppraisalBuyListProps) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'done' | 'failed'>(COPIED_FEEDBACK_MS);
  const feedback =
    copied === 'done'
      ? t('market.appraisal.sellPlan.copied')
      : copied === 'failed'
        ? t('market.appraisal.sellPlan.copyFailed')
        : null;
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
      ) : state === 'noAssets' ? (
        <div className="flex flex-col items-start gap-2">
          {grantNote}
          <Button size="sm" onClick={onFullList}>
            {t('market.appraisal.fittings.fullList')}
          </Button>
        </div>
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
              <span className="text-xl font-semibold tabular-nums">
                {covered
                  ? t('market.appraisal.fittings.nothing')
                  : noPrices
                    ? t('market.appraisal.fittings.noPrice')
                    : `${formatIsk(estimate.total)} ISK`}
              </span>
              {!covered && (
                <span className="text-xs text-text-dim">
                  {t('market.appraisal.fittings.types', { count: estimate.types })}
                </span>
              )}
            </p>
            {requestedShown && (
              <p className="text-[0.6875rem] text-text-dim">
                {t('market.appraisal.fittings.requested', {
                  hulls: t('market.appraisal.fittings.hulls', { count: hulls }),
                  fits: t('market.appraisal.fittings.fits', { count: fits }),
                })}
              </p>
            )}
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
          <Button
            variant="primary"
            className="max-sm:w-full"
            loading={copying}
            onClick={() => {
              if (estimate.types > 0) void onCopy().then((ok) => flash(ok ? 'done' : 'failed'));
            }}
            aria-disabled={estimate.types === 0 || undefined}
          >
            {feedback ?? t('market.appraisal.fittings.copy')}
          </Button>
          <LiveNote as="span" className="sr-only">
            {feedback}
          </LiveNote>
        </div>
      )}
    </Panel>
  );
}
