import { useCallback } from 'react';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadParagonIndex } from '../paragonHub';

export function useDesignsOnSale(typeId: number, wanted: boolean): number {
  const load = useCallback(() => loadParagonIndex(), []);
  return useKeyedLoad(wanted ? 'index' : null, load).data?.ships.get(typeId) ?? 0;
}
