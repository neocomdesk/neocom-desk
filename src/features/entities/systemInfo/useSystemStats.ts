import { useCallback } from 'react';
import { fetchSystemStats, type ZkillRead } from '@/lib/zkillboard';
import type { SystemStats } from '@/lib/zkillboardSystemStats';
import { useKeyedLoad, type AsyncLoad } from '@/lib/useAsyncLoad';

export function useSystemStats(systemId: number): AsyncLoad<ZkillRead<SystemStats>> {
  const load = useCallback(() => fetchSystemStats(systemId), [systemId]);
  return useKeyedLoad(String(systemId), load);
}
