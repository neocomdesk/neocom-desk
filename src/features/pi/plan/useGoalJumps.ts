import { useCallback, useMemo } from 'react';
import type { JumpsFn } from '@/engine/pi/goalTypes';
import { jumpsBetween, useSharedJumpBasis } from '@/features/route/jumpBasis';
import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';

const pairKey = (from: number, to: number) => `${from}>${to}`;

export function useGoalJumps(
  colonies: readonly { planet_id: number; solar_system_id: number }[],
  hubSystemId: number
): JumpsFn | undefined {
  const basis = useSharedJumpBasis();
  const systemKey = idSetKey(colonies.map((colony) => colony.solar_system_id));
  const load = useCallback(async () => {
    const ids = systemKey.split(',').map(Number);
    const pairs = [
      ...ids.flatMap((id) => [[id, hubSystemId] as const, [hubSystemId, id] as const]),
      ...ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b] as const)),
    ];
    return new Map(
      await Promise.all(
        pairs.map(async ([a, b]) => {
          const found = await jumpsBetween(a, b, basis).catch(() => null);
          return [pairKey(a, b), found?.kind === 'known' ? found.jumps : null] as const;
        })
      )
    );
  }, [systemKey, hubSystemId, basis]);
  const { data } = useKeyedLoad(
    `${basis.key}|${hubSystemId}|${systemKey}`,
    load,
    !basis.hydrated || systemKey === ''
  );
  return useMemo(() => {
    if (!data) return undefined;
    const systemOf = new Map(colonies.map((colony) => [colony.planet_id, colony.solar_system_id]));
    return (from, to) => {
      const a = from === 'hub' ? hubSystemId : systemOf.get(from);
      const b = to === 'hub' ? hubSystemId : systemOf.get(to);
      if (a === undefined || b === undefined) return null;
      return a === b ? 0 : (data.get(pairKey(a, b)) ?? null);
    };
  }, [data, colonies, hubSystemId]);
}
