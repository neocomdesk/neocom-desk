import { useCallback } from 'react';
import { routeExposure } from '@/features/route/routeExposure';
import { useSharedJumpBasis } from '@/features/route/jumpBasis';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { TRADE_HUBS, type TradeHub } from '@/market/hubs';
import { nearestHub, routeFigures, type NearestHub } from './sellRoute';

export function useNearestHub(homeId: number | null, current: TradeHub['id']): NearestHub | null {
  const basis = useSharedJumpBasis();
  const loader = useCallback(async () => {
    if (homeId === null) return null;
    const routes = await Promise.all(
      TRADE_HUBS.map(async (hub) => {
        const route = await routeExposure(homeId, hub.systemId, basis.rules, basis.network).catch(
          () => null
        );
        const figures =
          route?.kind === 'known' ? routeFigures(route.path.map((stop) => stop.security)) : null;
        return { hub: hub.id, figures };
      })
    );
    return nearestHub(routes, current);
  }, [homeId, basis, current]);
  const nearest = useKeyedLoad(
    `${basis.key}|${homeId}|${current}`,
    loader,
    homeId === null || !basis.hydrated
  );
  return nearest.data ?? null;
}
