import { useMemo, useState } from 'react';
import { assetStackValue, type AssetTreeNode } from '@/engine/assetTree';
import { isPriceSpike } from '@/engine/market/priceVsMedian';
import { useHubFor } from '@/features/market/hub';
import { useVsMedianScan, VS_MEDIAN_SCAN_LIMIT } from '@/features/market/useVsMedianByType';
import { DEFAULT_TRADE_HUB, getTradeHub } from '@/market/hubs';
import type { SearchHit } from './assetBrowseModel';
import type { AssetSort } from './assetSortPreference';
import { vsMedianOf, vsMedianTypeIds } from './assetVsMedian';

export function useAssetVsMedian({
  flat,
  ready,
  hits,
  levelNodes,
  priceByTypeId,
  itemValueByItemId,
}: {
  flat: boolean;
  ready: boolean;
  hits: SearchHit[];
  levelNodes: readonly AssetTreeNode[] | null;
  priceByTypeId: ReadonlyMap<number, number>;
  itemValueByItemId: ReadonlyMap<number, number>;
}) {
  const stacks = useMemo(() => {
    if (flat) return hits;
    return (levelNodes ?? [])
      .flatMap((node) => (node.kind === 'bay' ? node.children : [node]))
      .flatMap((node) =>
        node.kind === 'item'
          ? [
              {
                asset: node.asset,
                value: assetStackValue(node.asset, priceByTypeId, itemValueByItemId),
              },
            ]
          : []
      );
  }, [flat, hits, levelNodes, priceByTypeId, itemValueByItemId]);
  const { hubId, hydrated } = useHubFor('market');
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const [limit, setLimit] = useState(VS_MEDIAN_SCAN_LIMIT);
  const scan = useVsMedianScan(
    vsMedianTypeIds(stacks),
    hydrated ? hub.regionId : null,
    ready ? limit : VS_MEDIAN_SCAN_LIMIT
  );
  const { byType } = scan;
  const shownHits = useMemo(
    () =>
      ready ? hits.filter((hit) => isPriceSpike(vsMedianOf(hit.asset, byType) ?? null)) : hits,
    [ready, hits, byType]
  );
  const readyItemIds = useMemo(
    () => (ready ? new Set(shownHits.map((hit) => hit.asset.item_id)) : undefined),
    [ready, shownHits]
  );
  const [readySort, setReadySort] = useState<AssetSort>({ columnId: 'value', direction: 'desc' });
  return {
    vs90dByType: byType,
    shownHits,
    readyItemIds,
    readySort,
    setReadySort,
    vsScan: {
      ...scan,
      regionName: hub.regionName,
      next: Math.max(0, Math.min(VS_MEDIAN_SCAN_LIMIT, scan.total - limit)),
      checkMore: () => setLimit((n) => n + VS_MEDIAN_SCAN_LIMIT),
    },
  };
}

export type AssetVsScan = ReturnType<typeof useAssetVsMedian>['vsScan'];
