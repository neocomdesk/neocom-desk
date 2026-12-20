import { useEffect } from 'react';
import { subscribeCurrent } from '@/sync/freshness';
import { safeToRewrite } from './syncReadiness';

export function useReloadOnceSynced(
  awaiting: readonly number[] | undefined,
  reload: () => void
): void {
  useEffect(() => {
    if (!awaiting?.length) return;
    let done = false;
    const check = () => {
      if (done || !awaiting.every(safeToRewrite)) return;
      done = true;
      reload();
    };
    const stop = subscribeCurrent(check);
    check();
    return stop;
  }, [awaiting, reload]);
}
