import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Spinner } from '@/components/ui';
import type { BuyEstimate } from '@/engine/market/appraisalFittings';
import type { BuyListState } from './useFittingsBuyList';

interface AppraisalBuyNoticeProps {
  state: BuyListState;
  estimate: BuyEstimate;
  unresolved: number;
  unavailable: readonly string[];
  onRetry: () => void;
  onFullList: () => void;
  grantNote?: ReactNode;
}

export function AppraisalBuyNotice({
  state,
  estimate,
  unresolved,
  unavailable,
  onRetry,
  onFullList,
  grantNote,
}: AppraisalBuyNoticeProps) {
  const { t } = useTranslation();
  if (state === 'loading') return null;
  if (state === 'stale') {
    return (
      <p role="status" className="text-xs text-warning">
        {t('market.appraisal.fittings.stale')}
      </p>
    );
  }
  if (state === 'ownedLoading') {
    return <Spinner label={t('market.appraisal.fittings.readingAssets')} size="sm" showLabel />;
  }
  if (state === 'noAssets' || state === 'ownedFailed') {
    return (
      <div className="flex flex-col items-start gap-2">
        {state === 'noAssets' ? (
          grantNote
        ) : (
          <p role="alert" className="text-xs text-warning">
            {t('market.appraisal.fittings.assetsFailed')}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {state === 'ownedFailed' && (
            <Button size="sm" onClick={onRetry}>
              {t('common.retry')}
            </Button>
          )}
          <Button size="sm" onClick={onFullList}>
            {t('market.appraisal.fittings.fullList')}
          </Button>
        </div>
      </div>
    );
  }
  if (estimate.unpriced === 0 && unresolved === 0 && unavailable.length === 0) return null;
  return (
    <div role="status" className="flex flex-col gap-0.5 text-xs">
      {estimate.unpriced > 0 && (
        <p className="text-warning">
          {t('market.appraisal.fittings.partial', { count: estimate.unpriced })}
        </p>
      )}
      {unresolved > 0 && (
        <p className="text-warning">
          {t('market.appraisal.fittings.unresolved', { count: unresolved })}
        </p>
      )}
      {unavailable.length > 0 && (
        <p className="text-warning">
          {t('market.appraisal.fittings.partialAssets', { names: unavailable.join(', ') })}
        </p>
      )}
    </div>
  );
}
