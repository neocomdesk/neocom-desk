import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadGoalPlannerSnapshot, type GoalPlannerSnapshot } from './goalPlannerSnapshot';
import {
  SYNCED_PI_COLONY_CUSTOMS_KEY,
  SYNCED_PI_CUSTOMS_KEY,
  withLiveCustoms,
} from './customsOverride';
import { markReRead } from './snapshotLineage';

export interface PiSnapshotState {
  snapshot: GoalPlannerSnapshot | null;
  failed: boolean;
  retrying: boolean;
  retry: () => void;
}

export const SharedPiSnapshot = createContext<{
  characterId: number;
  state: PiSnapshotState;
} | null>(null);

export function PiSnapshotProvider({
  characterId,
  reloadKey = 0,
  children,
}: {
  characterId: number;
  reloadKey?: number;
  children: ReactNode;
}) {
  const state = useLoadedPiSnapshot(characterId, reloadKey);
  return createElement(SharedPiSnapshot.Provider, { value: { characterId, state } }, children);
}

export function usePiSnapshot(characterId: number | null, reloadKey = 0): PiSnapshotState {
  const shared = useContext(SharedPiSnapshot);
  const served = shared !== null && shared.characterId === characterId;
  const local = useLoadedPiSnapshot(served ? null : characterId, reloadKey);
  return served ? shared.state : local;
}

function useLoadedPiSnapshot(characterId: number | null, reloadKey: number): PiSnapshotState {
  const shown = useRef<{ characterId: number; snapshot: GoalPlannerSnapshot } | null>(null);
  const loader = useCallback(
    () =>
      loadGoalPlannerSnapshot(characterId as number).then((next) => {
        const previous = shown.current;
        if (previous?.characterId === characterId) markReRead(next, previous.snapshot);
        return next;
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [characterId, reloadKey]
  );
  const { status, data, retry: reload } = useKeyedLoad(characterId?.toString() ?? null, loader);
  const loaded = data ?? null;
  const customsRows = useLiveQuery(() =>
    db.settings.bulkGet([SYNCED_PI_CUSTOMS_KEY, SYNCED_PI_COLONY_CUSTOMS_KEY])
  );
  const snapshot = useMemo(() => {
    if (!loaded || !customsRows || characterId === null) return loaded;
    const [system, colony] = customsRows;
    const next = withLiveCustoms(loaded, characterId, system?.value, colony?.value);
    markReRead(next, loaded);
    return next;
  }, [loaded, customsRows, characterId]);
  useEffect(() => {
    shown.current = snapshot && characterId !== null ? { characterId, snapshot } : null;
  }, [characterId, snapshot]);
  const [retryFrom, setRetryFrom] = useState<GoalPlannerSnapshot | null>(null);
  const retrying = loaded !== null && loaded === retryFrom;
  const retry = useCallback(() => {
    setRetryFrom(loaded);
    reload();
  }, [loaded, reload]);
  return { snapshot, failed: status === 'failed', retrying, retry };
}
