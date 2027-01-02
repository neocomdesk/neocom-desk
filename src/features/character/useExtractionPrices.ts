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
  regionId: number;
  loaded: boolean;
  pricesFailed: boolean;
  netById: ReadonlyMap<number, number | null>;
  feesById: ReadonlyMap<number, OrderFeeContext>;
  injectorSell: number | null;
  extractorSell: number | null;
}

const NO_NETS: ExtractionNets['netById'] = new Map();
const NO_FEES: ExtractionNets['feesById'] = new Map();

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
      const injectorSell = prices?.get(LARGE_SKILL_INJECTOR_TYPE_ID)?.sellMin ?? null;
      const extractorSell = prices?.get(SKILL_EXTRACTOR_TYPE_ID)?.sellMin ?? null;
      const netById = new Map<number, number | null>();
      const feesById = new Map<number, OrderFeeContext>();
      await mapWithConcurrencyLimit(characterIds, ESI_FANOUT_CONCURRENCY, async (id) => {
        const fees = await loadSellFees(id, hub);
        feesById.set(id, fees);
        netById.set(id, extractionNet(injectorSell, extractorSell, fees));
      });
      return { netById, feesById, injectorSell, extractorSell, pricesFailed: prices === null };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `idsKey` is the id set's identity
    [hub, percent, idsKey]
  );
  const scope = `${hub.id}:${percent}`;
  const result = useKeptLoad(useKeyedLoad(hubHydrated ? `${scope}:${idsKey}` : null, load), scope);
  const netById = result.data?.netById ?? NO_NETS;

  return {
    hubName: hub.systemName,
    regionId: hub.regionId,
    loaded: result.status === 'ready' && characterIds.every((id) => netById.has(id)),
    pricesFailed: result.data?.pricesFailed ?? false,
    netById,
    feesById: result.data?.feesById ?? NO_FEES,
    injectorSell: result.data?.injectorSell ?? null,
    extractorSell: result.data?.extractorSell ?? null,
  };
}
