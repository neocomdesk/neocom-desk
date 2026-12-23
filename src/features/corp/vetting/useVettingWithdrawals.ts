import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useDeferredCommits } from '@/components/ui';
import type { VettingOverview, VettingReviewSummary } from '@/engine/vetting';
import { callableErrorReason } from '@/lib/callableError';
import { vettingBackend } from './vettingClient';
import { vettingErrorKey } from './vettingView';

export function useVettingWithdrawals(
  characterId: number | null,
  corporationId: number | null,
  refresh: (overview: VettingOverview) => void
) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { defer, settle, visible, toast } = useDeferredCommits();
  const [withdrawn, setWithdrawn] = useState<ReadonlyMap<string, VettingReviewSummary>>(new Map());
  const [failure, setFailure] = useState<string | null>(null);
  const [failurePath, setFailurePath] = useState(pathname);
  if (failurePath !== pathname) {
    setFailurePath(pathname);
    setFailure(null);
  }

  const withdraw = useCallback(
    ({ id, pilot }: Pick<VettingReviewSummary, 'id' | 'pilot'>) => {
      if (characterId === null || corporationId === null) return;
      setFailure(null);
      defer({
        id,
        message: t('vetting.withdraw.done', { name: pilot.name }),
        commit: async () => {
          const backend = vettingBackend();
          try {
            const review = await backend.withdrawRequest(characterId, corporationId, id);
            setWithdrawn((current) => new Map(current).set(id, review));
          } catch (error) {
            const reason = t(vettingErrorKey(callableErrorReason(error)));
            setFailure(t('vetting.withdraw.failed', { name: pilot.name, reason }));
            await backend.overview(characterId, corporationId).then(refresh, () => undefined);
          }
        },
      });
    },
    [characterId, corporationId, defer, refresh, t]
  );

  const shown = useCallback(
    (reviews: readonly VettingReviewSummary[]) =>
      visible(reviews).map((review) =>
        review.state === 'requested' ? (withdrawn.get(review.id) ?? review) : review
      ),
    [visible, withdrawn]
  );

  const clearFailure = useCallback(() => setFailure(null), []);
  return { withdraw, shown, settle, failure, clearFailure, toast };
}

export type VettingWithdrawals = ReturnType<typeof useVettingWithdrawals>;
