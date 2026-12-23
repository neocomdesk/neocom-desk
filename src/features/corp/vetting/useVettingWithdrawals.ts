import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDeferredCommits } from '@/components/ui';
import type { VettingOverview, VettingReviewSummary } from '@/engine/vetting';
import { callableErrorReason } from '@/lib/callableError';
import { vettingBackend } from './vettingClient';
import { vettingErrorKey } from './vettingView';

export interface VettingWithdrawals {
  withdraw: (review: Pick<VettingReviewSummary, 'id' | 'pilot'>) => void;
  shown: (reviews: readonly VettingReviewSummary[]) => VettingReviewSummary[];
  settle: () => Promise<void>;
  failure: string | null;
  toast: ReturnType<typeof useDeferredCommits>['toast'];
}

export function useVettingWithdrawals(
  characterId: number | null,
  corporationId: number | null,
  refresh: (overview: VettingOverview) => void
): VettingWithdrawals {
  const { t } = useTranslation();
  const { items, defer, commit, visible, toast } = useDeferredCommits();
  const [withdrawn, setWithdrawn] = useState<ReadonlyMap<string, VettingReviewSummary>>(new Map());
  const [failed, setFailed] = useState<{ name: string; reason: string | null } | null>(null);
  const inFlight = useRef(new Set<Promise<void>>());

  const withdraw = useCallback<VettingWithdrawals['withdraw']>(
    ({ id, pilot }) => {
      if (characterId === null || corporationId === null) return;
      const send = async () => {
        try {
          const review = await vettingBackend().withdrawRequest(characterId, corporationId, id);
          setWithdrawn((current) => new Map(current).set(id, review));
        } catch (error) {
          setFailed({ name: pilot.name, reason: callableErrorReason(error) });
          await vettingBackend()
            .overview(characterId, corporationId)
            .then(refresh, () => undefined);
        }
      };
      setFailed(null);
      defer({
        id,
        message: t('vetting.withdraw.done', { name: pilot.name }),
        commit: () => {
          const sent = send().finally(() => inFlight.current.delete(sent));
          inFlight.current.add(sent);
          return sent;
        },
      });
    },
    [characterId, corporationId, defer, refresh, t]
  );

  const settle = useCallback(async () => {
    for (const item of items) commit(item.id);
    await Promise.all(inFlight.current);
  }, [items, commit]);

  const shown = useCallback<VettingWithdrawals['shown']>(
    (reviews) =>
      visible(reviews).map((review) =>
        review.state === 'requested' ? (withdrawn.get(review.id) ?? review) : review
      ),
    [visible, withdrawn]
  );

  const failure = useMemo(
    () =>
      failed &&
      t('vetting.withdraw.failed', {
        name: failed.name,
        reason: t(vettingErrorKey(failed.reason)),
      }),
    [failed, t]
  );

  return { withdraw, shown, settle, failure, toast };
}
