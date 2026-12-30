import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  DataTable,
  SearchInput,
  SearchSelect,
  TypeIcon,
  type DataTableColumn,
} from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { loadTypeNames } from '@/features/character/typeNames';
import { lpStorePath } from '@/features/loyalty/lpStorePath';
import {
  groupByProduct,
  loadLpStoreSnapshot,
  nearestStation,
  offersRequiring,
} from '@/features/loyalty/lpStoreSnapshot';
import { NearestStationLine } from '@/features/loyalty/NearestStationLine';
import { useCurrentSystem, useJumpRangeFilter } from '@/features/route/currentSystem';
import { formatCount } from '@/lib/formatCount';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadLpCorporations } from '@/sde/loadMarketSde';
import { WhatToDoOption, type LeaveProps } from './WhatToDoOption';

export const LP_REWARDS_SHOWN = 10;

interface Reward {
  offerId: number;
  productTypeId: number;
  productName: string;
  quantity: number;
}

interface Store {
  corporationId: number;
  corpName: string;
  systemIds: readonly number[];
  rewards: Reward[];
}

async function loadLpUses(typeId: number) {
  const read = await loadLpStoreSnapshot();
  if (read.cached === null) throw new Error('LP store snapshot unavailable');
  const { rows } = read.cached.data;
  const products = groupByProduct(offersRequiring(rows, typeId));
  if (products.length === 0) return { rewardCount: 0, stores: [] };
  const [corporations, names] = await Promise.all([
    loadLpCorporations(),
    loadTypeNames(products.map((product) => product.productTypeId)),
  ]);
  const corpNames = new Map(corporations.map((corp) => [corp.id, corp.name]));
  const systems = new Map(rows.map((row) => [row.corporationId, row.systemIds]));
  const stores = new Map<number, Store>();
  for (const { productTypeId, quantity, stores: sellers } of products) {
    const productName = names.get(productTypeId) ?? String(productTypeId);
    for (const { corporationId, offerId } of sellers) {
      const store = stores.get(corporationId) ?? {
        corporationId,
        corpName: corpNames.get(corporationId) ?? String(corporationId),
        systemIds: systems.get(corporationId) ?? [],
        rewards: [],
      };
      stores.set(corporationId, store);
      store.rewards.push({ offerId, productTypeId, productName, quantity });
    }
  }
  for (const store of stores.values()) {
    store.rewards.sort((a, b) => a.productName.localeCompare(b.productName));
  }
  return {
    rewardCount: new Set(products.map((product) => product.productTypeId)).size,
    stores: [...stores.values()],
  };
}

export function LpStoreOption({ typeId, onNavigate, replace }: { typeId: number } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadLpUses(typeId), [typeId]);
  const { data, status } = useKeyedLoad(String(typeId), load);
  const label = t('market.itemDetail.whatToDo.lpStores');
  if (status === 'failed') {
    return (
      <WhatToDoOption label={label}>
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.lpUnavailable')}</p>
      </WhatToDoOption>
    );
  }
  if (!data || data.stores.length === 0) return null;
  return (
    <WhatToDoOption
      label={label}
      headline={t('market.itemDetail.whatToDo.lpRewards', { count: data.rewardCount })}
    >
      <StoreRewards stores={data.stores} onNavigate={onNavigate} replace={replace} />
    </WhatToDoOption>
  );
}

function StoreRewards({ stores, onNavigate, replace }: { stores: readonly Store[] } & LeaveProps) {
  const { t } = useTranslation();
  const current = useCurrentSystem();
  const { jumps } = useJumpRangeFilter(current, 'any');
  const [picked, setPicked] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [showAll, setShowAll] = useState(false);

  const byDistance = useMemo(
    () =>
      stores
        .map((store) => ({ store, jumps: nearestStation(store.systemIds, jumps)?.jumps ?? null }))
        .sort(
          (a, b) =>
            (a.jumps ?? Infinity) - (b.jumps ?? Infinity) ||
            a.store.corpName.localeCompare(b.store.corpName)
        ),
    [stores, jumps]
  );
  const store = (byDistance.find((entry) => entry.store.corporationId === picked) ?? byDistance[0])
    .store;
  const needle = query.trim().toLowerCase();
  const matches = needle
    ? store.rewards.filter((reward) => reward.productName.toLowerCase().includes(needle))
    : store.rewards;
  const shown = showAll ? matches : matches.slice(0, LP_REWARDS_SHOWN);

  const columns: DataTableColumn<Reward>[] = [
    {
      id: 'reward',
      header: t('market.itemDetail.whatToDo.lpReward'),
      stickyStart: true,
      stickyStartOnPanel: 'panel-2',
      render: (reward) => (
        <span className="flex items-center gap-2">
          <TypeIcon
            typeId={reward.productTypeId}
            size={32}
            width={20}
            height={20}
            className="shrink-0"
          />
          <Link
            to={lpStorePath(store.corporationId, reward.offerId)}
            replace={replace}
            onClick={onNavigate}
            className={inlineLinkClassName}
          >
            {reward.productName}
          </Link>
        </span>
      ),
    },
    {
      id: 'quantity',
      header: t('market.itemDetail.whatToDo.lpTradeIn'),
      align: 'right',
      render: (reward) => formatCount(reward.quantity),
    },
  ];

  return (
    <>
      {byDistance.length > 1 && (
        <SearchSelect
          options={byDistance.map((entry) => ({
            id: entry.store.corporationId,
            name:
              entry.jumps === null
                ? entry.store.corpName
                : `${entry.store.corpName} · ${t('loyaltyStore.nearestStation.jumps', { count: entry.jumps })}`,
          }))}
          value={store.corporationId}
          onChange={(id) => {
            setPicked(id);
            setShowAll(false);
          }}
          searchPlaceholder={t('market.itemDetail.whatToDo.lpStoreSearch')}
          noResultsLabel={t('market.itemDetail.whatToDo.lpNoMatch')}
          aria-label={t('market.itemDetail.whatToDo.lpStore')}
          size="sm"
        />
      )}
      {byDistance.length === 1 && <p className="font-semibold text-text">{store.corpName}</p>}
      <NearestStationLine
        corporationId={store.corporationId}
        replace={replace}
        onNavigate={onNavigate}
      />
      {store.rewards.length > LP_REWARDS_SHOWN && (
        <SearchInput
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('market.itemDetail.whatToDo.lpFilterPlaceholder')}
          aria-label={t('market.itemDetail.whatToDo.lpFilterPlaceholder')}
        />
      )}
      {shown.length === 0 ? (
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.lpNoMatch')}</p>
      ) : (
        <DataTable
          columns={columns}
          rows={shown}
          rowKey={(reward) => `${reward.productTypeId}:${reward.quantity}`}
          label={t('market.itemDetail.whatToDo.lpStores')}
          density="compact"
          responsive="table"
          stickyHeader={false}
        />
      )}
      <p className="text-text-dim">{t('market.itemDetail.whatToDo.lpCostNote')}</p>
      <div className="flex flex-wrap items-center gap-3">
        {shown.length < matches.length && (
          <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>
            {t('market.itemDetail.whatToDo.showAll', { count: matches.length })}
          </Button>
        )}
        <Link
          to={lpStorePath(store.corporationId)}
          replace={replace}
          onClick={onNavigate}
          className={inlineLinkClassName}
        >
          {t('market.itemDetail.whatToDo.lpOpenStore')}
        </Link>
      </div>
    </>
  );
}
