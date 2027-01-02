import { useCallback } from 'react';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import {
  extractionNet,
  LARGE_SKILL_INJECTOR_TYPE_ID,
  SKILL_EXTRACTOR_TYPE_ID,
} from '@/engine/skills/spExtraction';
import type { OrderFeeContext } from '@/engine/market/orderFees';
import { SKILL_IDS } from '@/engine/industry/types';
import { loadCharacterModifiers } from '@/features/character/characterModifiers';
import { loadCharacterStandings } from '@/features/character/standings';
import { useHubFor } from '@/features/market/hub';
import { resolveHubStandings, zeroStandingsAt } from '@/features/market/useTradeHubStandings';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { getHubPricesAt } from '@/features/market/hubPricesAtPercent';
import { usePricePercentFor } from '@/features/market/pagePricePercents';
import { ESI_FANOUT_CONCURRENCY, mapWithConcurrencyLimit } from '@/lib/concurrency';
import { idSetKey } from '@/lib/idSetKey';

export interface ExtractionNets {
  hubName: string;
  loaded: boolean;
  netById: ReadonlyMap<number, number | null>;
}

const NO_NETS: ExtractionNets['netById'] = new Map();

async function loadSellFees(characterId: number, hub: TradeHub): Promise<OrderFeeContext> {
  const [modifiers, standing] = await Promise.all([
    loadCharacterModifiers(characterId, Date.now(), { skipQueueWithoutScope: true }).catch(
      () => null
    ),
    loadCharacterStandings(characterId)
      .then((entries) => resolveHubStandings(hub, entries))
      .catch(() => zeroStandingsAt(hub.id)),
  ]);
  return {
    accountingLevel: modifiers?.skills[SKILL_IDS.accounting] ?? 0,
    brokerRelationsLevel: modifiers?.skills[SKILL_IDS.brokerRelations] ?? 0,
    standing,
  };
}

export function useExtractionPrices(characterIds: readonly number[]): ExtractionNets {
  const { hubId, hydrated: hubHydrated } = useHubFor('skills');
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const percent = usePricePercentFor('skills');
  const idsKey = idSetKey(characterIds);

  const load = useCallback(
    async () => {
      const prices = await getHubPricesAt(
        hub,
        [LARGE_SKILL_INJECTOR_TYPE_ID, SKILL_EXTRACTOR_TYPE_ID],
        percent
      ).catch(() => null);
      const netById = new Map<number, number | null>();
      await mapWithConcurrencyLimit(characterIds, ESI_FANOUT_CONCURRENCY, async (id) => {
        netById.set(
          id,
          extractionNet(
            prices?.get(LARGE_SKILL_INJECTOR_TYPE_ID)?.sellMin ?? null,
            prices?.get(SKILL_EXTRACTOR_TYPE_ID)?.sellMin ?? null,
            await loadSellFees(id, hub)
          )
        );
      });
      return netById;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `idsKey` is the id set's identity
    [hub, percent, idsKey]
  );
  const scope = `${hub.id}:${percent}`;
  const result = useKeptLoad(useKeyedLoad(hubHydrated ? `${scope}:${idsKey}` : null, load), scope);
  const netById = result.data ?? NO_NETS;

  return {
    hubName: hub.systemName,
    loaded: result.status === 'ready' && characterIds.every((id) => netById.has(id)),
    netById,
  };
}
