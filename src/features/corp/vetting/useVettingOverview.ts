import { useCallback, useState } from 'react';
import type { VettingOverview } from '@/engine/vetting';
import { callableErrorCode } from '@/lib/callableError';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import { vettingBackend } from './vettingClient';

export type VettingOverviewState =
  | { status: 'loading' }
  | { status: 'denied' }
  | { status: 'failed' }
  | { status: 'ready'; overview: VettingOverview };

export interface VettingOverviewData {
  state: VettingOverviewState;
  characterId: number | null;
  corporationId: number | null;
  reload: () => void;
  replace: (overview: VettingOverview) => void;
}

async function readOverview(
  characterId: number,
  corporationId: number
): Promise<VettingOverviewState> {
  try {
    return {
      status: 'ready',
      overview: await vettingBackend().overview(characterId, corporationId),
    };
  } catch (error) {
    if (callableErrorCode(error) === 'permission-denied') return { status: 'denied' };
    throw error;
  }
}

export function useVettingOverview(): VettingOverviewData {
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const [attempt, setAttempt] = useState(0);
  const key =
    characterId === null || corporationId === null
      ? null
      : `${characterId}:${corporationId}:${attempt}`;
  const loader = useCallback(
    () => readOverview(characterId ?? 0, corporationId ?? 0),
    [characterId, corporationId]
  );
  const load = useKeyedLoad(key, loader);
  const [replaced, setReplaced] = useState<{ key: string; overview: VettingOverview } | null>(null);
  if (replaced !== null && replaced.key !== key) setReplaced(null);
  const state: VettingOverviewState =
    replaced !== null && replaced.key === key
      ? { status: 'ready', overview: replaced.overview }
      : load.status === 'ready'
        ? load.data
        : { status: load.status === 'failed' ? 'failed' : 'loading' };

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const replace = useCallback(
    (overview: VettingOverview) => {
      if (key !== null) setReplaced({ key, overview });
    },
    [key]
  );

  return { state, characterId, corporationId, reload, replace };
}
