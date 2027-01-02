import { idSetKey } from '@/lib/idSetKey';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useCallback, useMemo } from 'react';
import type { JumpsFn, PlannerColony } from '@/engine/pi/goalTypes';
import type { PiData } from '@/sde/types';
import { jumpsBetween, useSharedJumpBasis } from '@/features/route/jumpBasis';
import { chainBasisKey } from './useChainEstimates';
import type { PlanAdvice } from './planAdviceModel';

let cachedPairs: { key: string; byPair: Map<string, number | null> } | null = null;

export function resetChainInputs(): void {
  cachedPairs = null;
}

export function coloniesKey(colonies: readonly PlannerColony[]): string {
  return JSON.stringify(
    colonies.map((c) => [
      c.planetId,
      c.planetType,
      c.budget,
      c.newLinkCost,
      c.headsPerExtractor,
      c.taxRate,
      [...c.ratePerEcu].map(([id, rate]) => [id, rate.unitsPerHour, rate.source]),
      c.current.p0TypeIds,
      c.current.productTypeIds,
      c.current.ecusByP0 ? [...c.current.ecusByP0] : null,
    ])
  );
}

function useColonyJumps(
  systemOf: ReadonlyMap<number, number>,
  enabled: boolean
): {
  fn: JumpsFn | undefined;
  key: string | null;
} {
  const basis = useSharedJumpBasis();
  const systemKey = idSetKey(systemOf.values());
  const wanted = `${basis.key}|${systemKey}`;
  const counted = cachedPairs?.key === wanted;
  const count = useCallback(async () => {
    const ids = systemKey === '' ? [] : systemKey.split(',').map(Number);
    const pairIds = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => [a, b] as const));
    const between = await Promise.all(
      pairIds.map(([a, b]) =>
        jumpsBetween(a, b, basis)
          .then((r) => (r.kind === 'known' ? r.jumps : null))
          .catch(() => null)
      )
    );
    cachedPairs = {
      key: wanted,
      byPair: new Map(pairIds.map(([a, b], i) => [`${a}>${b}`, between[i]])),
    };
    return cachedPairs;
  }, [basis, systemKey, wanted]);
  const { data: loaded } = useKeyedLoad(wanted, count, !enabled || !basis.hydrated || counted);
  const pairs = counted ? cachedPairs : loaded;

  return useMemo(() => {
    if (!enabled || !pairs || pairs.key !== wanted) return { fn: undefined, key: null };
    const fn: JumpsFn = (from, to) => {
      if (from === 'hub' || to === 'hub') return null;
      const a = systemOf.get(from);
      const b = systemOf.get(to);
      if (a === undefined || b === undefined) return null;
      if (a === b) return 0;
      return pairs.byPair.get(`${a}>${b}`) ?? null;
    };
    return { fn, key: wanted };
  }, [pairs, wanted, systemOf, enabled]);
}

export interface ChainInputs {
  colonies: readonly PlannerColony[];
  jumps: JumpsFn | undefined;
  key: string | null;
}

export function useChainInputs(
  advice: PlanAdvice,
  pi: PiData | null,
  enabled: boolean
): ChainInputs {
  const colonies = advice.chainColonies;
  const systemOf = useMemo(
    () => new Map(advice.colonies.map((colony) => [colony.planetId, colony.systemId])),
    [advice.colonies]
  );
  const jumps = useColonyJumps(systemOf, enabled);
  const types = useMemo(
    () => [...new Set(colonies.map((colony) => colony.planetType))].sort(),
    [colonies]
  );
  const free = advice.slots.free;
  const basisKey = useMemo(
    () => (enabled && pi ? chainBasisKey(advice.chainBasis, pi) : null),
    [enabled, advice.chainBasis, pi]
  );
  const colonyKey = useMemo(() => (enabled ? coloniesKey(colonies) : null), [enabled, colonies]);
  const key =
    jumps.key === null || basisKey === null
      ? null
      : JSON.stringify([basisKey, colonyKey, jumps.key, types, free]);
  return { colonies, jumps: jumps.fn, key };
}
