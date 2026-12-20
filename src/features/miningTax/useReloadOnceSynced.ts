import { useEffect } from 'react';
import { scheduleSync } from '@/sync';
import { subscribeCurrent } from '@/sync/freshness';
import { REWRITE_COLLECTIONS, safeToRewrite } from './syncReadiness';

export function useReloadOnceSynced(
  awaiting: readonly number[] | undefined,
  reload: () => void
): void {
  useEffect(() => {
    if (!awaiting?.length) return;
    let done = false;
    const check = () => {
      if (done || !awaiting.some(safeToRewrite)) return;
      done = true;
      reload();
    };
    const stop = subscribeCurrent(check);
    check();
    for (const characterId of awaiting.filter((id) => !safeToRewrite(id))) {
      scheduleSync(characterId, { collections: REWRITE_COLLECTIONS });
    }
    return stop;
  }, [awaiting, reload]);
}
