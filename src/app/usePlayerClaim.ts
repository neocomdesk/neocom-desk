import { useEffect, useRef } from 'react';
import { MINUTE_MS } from '@/lib/age';
import { reportFailure } from '@/observability/reportFailure';
import { isSyncConfigured } from './syncStatus';

export const PLAYER_CLAIM_DELAY_MS = 15_000;
export const PLAYER_CLAIM_POLL_MS = 10 * MINUTE_MS;

export function usePlayerClaim(characterIds: readonly number[]): void {
  const claimed = useRef(new Set<string>());
  const key = [...characterIds].sort((a, b) => a - b).join(',');
  useEffect(() => {
    if (characterIds.length < 1 || !isSyncConfigured() || claimed.current.has(key)) return;
    let poll: number | undefined;
    const claim = () =>
      void import('@/features/corpTaxBook/playerApi')
        .then((m) => m.claimPlayerCharactersWhenUsed(characterIds))
        .then((result) => {
          if (!result) return;
          claimed.current.add(key);
          window.clearInterval(poll);
        })
        .catch((e: unknown) => reportFailure('sync', e));
    const timer = window.setTimeout(() => {
      poll = window.setInterval(claim, PLAYER_CLAIM_POLL_MS);
      claim();
    }, PLAYER_CLAIM_DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
