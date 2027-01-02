import { useCallback } from 'react';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';
import { loadReactionMixData, type ReactionMixData } from './loadReactionMixData';

export function useReactionMixData(dataKey: string, idle: boolean): AsyncLoad<ReactionMixData> {
  const loader = useCallback(() => loadReactionMixData(dataKey), [dataKey]);
  return useKeyedLoad(dataKey, loader, idle);
}
