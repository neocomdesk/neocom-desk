import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useInRouterContext } from 'react-router-dom';
import {
  Button,
  DataTable,
  Disclosure,
  IskAmount,
  TypeIcon,
  type DataTableColumn,
} from '@/components/ui';
import { buttonClassName } from '@/components/ui/buttonClassName';
import { DividedList } from '@/components/ui/DividedList';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { ALL_REGIONS } from '@/engine/market/locationMode';
import { buildMarketParams } from '@/engine/market/urlState';
import { approxIsk } from '@/features/campaigns/turnInContent';
import { TurnInDetailBody } from '@/features/campaigns/TurnInDetail';
import { useTurnInOffers } from '@/features/campaigns/useTurnIns';
import { loadTypeNames } from '@/features/character/typeNames';
import { ItemInfoLink } from '@/features/entities';
import { lpStorePath } from '@/features/loyalty/lpStorePath';
import {
  groupByProduct,
  loadLpStoreSnapshot,
  offersRequiring,
  type LpRequiredProduct,
} from '@/features/loyalty/lpStoreSnapshot';
import { formatCount } from '@/lib/formatCount';
import { formatIsk, marketIskDecimals } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { COMPARED_HUBS, type TradeHub } from '@/market/hubs';
import { loadReprocessing } from '@/sde/loadSde';
import { loadLpCorporations } from '@/sde/loadMarketSde';
import { getHubPrices } from '@/market/prices';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import { buildCompareHubRows } from './compareHubsRows';
import { MarketItemLink } from './MarketItemLink';
import { useCompareHubs } from './useCompareHubs';
import { UsedInSection } from './UsedInSection';

export const LP_STORES_SHOWN = 6;

interface LeaveProps {
  onNavigate: () => void;
  replace: boolean;
}

interface ItemProps {
  typeId: number;
  itemName: string;
}

export function WhatToDoSection({
  typeId,
  itemName,
  hub,
  tradable,
  onNavigate,
  replace,
}: ItemProps & { hub: TradeHub; tradable: boolean } & LeaveProps) {
  const { t } = useTranslation();
  const inRouter = useInRouterContext();
  const leave = { onNavigate, replace };
  if (!inRouter || !tradable) return <UsedInSection typeId={typeId} onNavigate={onNavigate} />;
  return (
    <section className="space-y-2">
      <h3 className={eyebrowClassName}>{t('market.itemDetail.whatToDo.title')}</h3>
      <DividedList key={typeId} surface="none">
        <SellOption typeId={typeId} itemName={itemName} {...leave} />
        <TurnInOption typeId={typeId} itemName={itemName} hub={hub} />
        <ReprocessOption typeId={typeId} itemName={itemName} hub={hub} {...leave} />
        <LpStoreOption typeId={typeId} {...leave} />
        <UsedInSection typeId={typeId} onNavigate={onNavigate} className="" />
      </DividedList>
    </section>
  );
}

function Option({
  label,
  headline,
  defaultOpen = false,
  children,
}: {
  label: string;
  headline?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Disclosure
      label={label}
      trailing={headline === undefined ? undefined : <span className="text-xs">{headline}</span>}
      expanded={open}
      onToggle={() => setOpen((value) => !value)}
    >
      <div className="space-y-2 px-2.5 py-2 text-xs">{children}</div>
    </Disclosure>
  );
}

type HubQuote = {
  hub: (typeof COMPARED_HUBS)[number];
  buy: number | null;
  sell: number | null;
  jumps: number | null;
};

function price(value: number | null): ReactNode {
  return value === null ? '—' : <IskAmount value={value} decimals={marketIskDecimals(value)} />;
}

function SellOption({ typeId, itemName, onNavigate, replace }: ItemProps & LeaveProps) {
  const { t } = useTranslation();
  const items = useMemo(() => [{ typeId, itemName }], [typeId, itemName]);
  const hubsData = useCompareHubs(items, true);
  const [row] = buildCompareHubRows(items, hubsData);
  const label = t('market.itemDetail.whatToDo.sell');
  if (COMPARED_HUBS.some((hub) => row.quotes[hub.id].loading)) {
    return (
      <Option label={label} headline="…" defaultOpen>
        {t('common.loading')}
      </Option>
    );
  }

  const quotes: HubQuote[] = COMPARED_HUBS.map((hub) => ({
    hub,
    buy: row.quotes[hub.id].buy,
    sell: row.quotes[hub.id].sell,
    jumps: hubsData.jumps[hub.id],
  }))
    .filter((quote) => quote.buy !== null || quote.sell !== null)
    .sort((a, b) => (b.buy ?? 0) - (a.buy ?? 0) || (b.sell ?? 0) - (a.sell ?? 0));
  const unreachable = COMPARED_HUBS.some((hub) => row.unreachable[hub.id]);
  const best = quotes[0];
  const headline = !best
    ? t(
        unreachable
          ? 'market.itemDetail.whatToDo.pricesUnavailable'
          : 'market.itemDetail.whatToDo.noOrders'
      )
    : `${t(best.buy === null ? 'market.itemDetail.whatToDo.sellOrder' : 'market.itemDetail.whatToDo.sellNow')} ${formatIsk(best.buy ?? best.sell ?? 0, 0)} · ${best.hub.systemName}`;

  const columns: DataTableColumn<HubQuote>[] = [
    {
      id: 'hub',
      header: t('market.itemDetail.whatToDo.hub'),
      render: (quote) => (
        <MarketItemLink
          typeId={typeId}
          hubId={quote.hub.id}
          replace={replace}
          onClick={onNavigate}
          className={inlineLinkClassName}
        >
          {quote.hub.systemName}
        </MarketItemLink>
      ),
    },
    {
      id: 'jumps',
      header: t('market.itemDetail.whatToDo.jumpsColumn'),
      align: 'right',
      render: (quote) => (quote.jumps === null ? '—' : formatCount(quote.jumps)),
    },
    {
      id: 'buy',
      header: t('market.itemDetail.whatToDo.sellNow'),
      align: 'right',
      cellClassName: (quote) =>
        quote === best && quote.buy !== null ? 'font-semibold text-success' : undefined,
      render: (quote) => price(quote.buy),
    },
    {
      id: 'sell',
      header: t('market.itemDetail.whatToDo.sellOrder'),
      align: 'right',
      render: (quote) => price(quote.sell),
    },
  ];

  return (
    <Option label={label} headline={headline} defaultOpen>
      {quotes.length > 0 && (
        <DataTable
          columns={columns}
          rows={quotes}
          rowKey={(quote) => quote.hub.id}
          label={label}
          density="compact"
          responsive="table"
          stickyHeader={false}
        />
      )}
      {quotes.length > 0 && unreachable && (
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.pricesUnavailable')}</p>
      )}
      <p>
        <Link
          to={`/market/browser?${new URLSearchParams(buildMarketParams(typeId, { mode: 'region', regionId: ALL_REGIONS })).toString()}`}
          replace={replace}
          onClick={onNavigate}
          className={inlineLinkClassName}
        >
          {t('market.itemDetail.whatToDo.allRegions')}
        </Link>
      </p>
    </Option>
  );
}

function TurnInOption({ typeId, itemName, hub }: ItemProps & { hub: TradeHub }) {
  const { t } = useTranslation();
  const offer = useTurnInOffers(hub).data?.offerFor(typeId) ?? null;
  if (offer === null) return null;
  return (
    <Option
      label={t('market.itemDetail.whatToDo.turnIn')}
      headline={[approxIsk(offer.totalPerItem), offer.systemName].filter(Boolean).join(' · ')}
    >
      <p className="text-text">{offer.campaignTitle}</p>
      <TurnInDetailBody name={itemName} offer={offer} />
    </Option>
  );
}

async function loadLpUses(typeId: number) {
  const read = await loadLpStoreSnapshot();
  if (read.cached === null) throw new Error('LP store snapshot unavailable');
  const products = groupByProduct(offersRequiring(read.cached.data.rows, typeId));
  if (products.length === 0) return [];
  const [corporations, names] = await Promise.all([
    loadLpCorporations(),
    loadTypeNames(products.map((product) => product.productTypeId)),
  ]);
  const corpNames = new Map(corporations.map((corp) => [corp.id, corp.name]));
  return products
    .map((product: LpRequiredProduct) => ({
      ...product,
      productName: names.get(product.productTypeId) ?? String(product.productTypeId),
      stores: product.stores
        .map((store) => ({
          ...store,
          corpName: corpNames.get(store.corporationId) ?? String(store.corporationId),
        }))
        .sort((a, b) => a.corpName.localeCompare(b.corpName)),
    }))
    .sort((a, b) => a.productName.localeCompare(b.productName));
}

function LpStoreOption({ typeId, onNavigate, replace }: { typeId: number } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadLpUses(typeId), [typeId]);
  const { data, status } = useKeyedLoad(String(typeId), load);
  const [showAll, setShowAll] = useState(false);
  const products = data ?? [];
  const label = t('market.itemDetail.whatToDo.lpStores');
  if (status === 'failed') {
    return (
      <Option label={label}>
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.lpUnavailable')}</p>
      </Option>
    );
  }
  if (products.length === 0) return null;
  const storeCount = products.reduce((sum, product) => sum + product.stores.length, 0);
  const truncated = !showAll && products.some((product) => product.stores.length > LP_STORES_SHOWN);
  return (
    <Option
      label={label}
      headline={t('market.itemDetail.whatToDo.lpRewards', { count: products.length })}
    >
      <ul className="divide-y divide-line">
        {products.map((product) => (
          <li
            key={`${product.productTypeId}:${product.quantity}`}
            className="space-y-1 py-2 first:pt-0 last:pb-0"
          >
            <p className="flex items-center gap-2">
              <TypeIcon
                typeId={product.productTypeId}
                size={32}
                width={20}
                height={20}
                className="shrink-0"
              />
              <span className="min-w-0 text-text-dim">
                {t('market.itemDetail.whatToDo.lpTakes', { count: product.quantity })}{' '}
                <ItemInfoLink typeId={product.productTypeId}>{product.productName}</ItemInfoLink>
              </span>
            </p>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 pl-7 sm:grid-cols-2">
              {(showAll ? product.stores : product.stores.slice(0, LP_STORES_SHOWN)).map(
                (store) => (
                  <li key={store.corporationId} className="truncate">
                    <Link
                      to={lpStorePath(store.corporationId, store.offerId)}
                      replace={replace}
                      onClick={onNavigate}
                      className={inlineLinkClassName}
                    >
                      {store.corpName}
                    </Link>
                  </li>
                )
              )}
            </ul>
          </li>
        ))}
      </ul>
      {truncated && (
        <Button size="sm" variant="ghost" onClick={() => setShowAll(true)}>
          {t('market.itemDetail.whatToDo.showAll', { count: storeCount })}
        </Button>
      )}
    </Option>
  );
}

async function loadYield(typeId: number, itemName: string, hub: TradeHub) {
  const entry = (await loadReprocessing())[String(typeId)];
  if (!entry || entry.materials.length === 0) return null;
  const ids = entry.materials.map((material) => material.typeID);
  const [names, prices] = await Promise.all([
    loadTypeNames(ids),
    getHubPrices(hub, ids).catch(() => null),
  ]);
  const batch = entry.materials.reduce<number | null>((sum, material) => {
    const buy = prices?.get(material.typeID)?.buyMax;
    return sum === null || !buy ? null : sum + buy * material.quantity;
  }, 0);
  return {
    portionSize: entry.portionSize,
    appraiseText: `${itemName}\t${entry.portionSize}`,
    valueEach: batch === null ? null : batch / entry.portionSize,
    materials: entry.materials.map((material) => ({
      ...material,
      name: names.get(material.typeID) ?? String(material.typeID),
    })),
  };
}

function ReprocessOption({
  typeId,
  itemName,
  hub,
  onNavigate,
  replace,
}: ItemProps & { hub: TradeHub } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadYield(typeId, itemName, hub), [typeId, itemName, hub]);
  const { data: yields, status } = useKeyedLoad(`${typeId}:${itemName}:${hub.id}`, load);
  const label = t('market.itemDetail.whatToDo.reprocess');
  if (status === 'failed') {
    return (
      <Option label={label}>
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.reprocessUnavailable')}</p>
      </Option>
    );
  }
  if (!yields) return null;
  return (
    <Option
      label={label}
      headline={
        yields.valueEach === null
          ? undefined
          : `${t('market.itemDetail.whatToDo.upTo', { isk: formatIsk(yields.valueEach, 0) })} · ${hub.systemName}`
      }
    >
      <p className="text-text-dim">
        {t('market.itemDetail.whatToDo.reprocessBatch', { count: yields.portionSize })}
      </p>
      <ul className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
        {yields.materials.map((material) => (
          <li key={material.typeID} className="flex items-center gap-2">
            <TypeIcon
              typeId={material.typeID}
              size={32}
              width={20}
              height={20}
              className="shrink-0"
            />
            <ItemInfoLink typeId={material.typeID} className="min-w-0 truncate">
              {material.name}
            </ItemInfoLink>
            <span className="ml-auto tabular-nums text-text">{formatCount(material.quantity)}</span>
          </li>
        ))}
      </ul>
      <Link
        to="/market/appraisal"
        state={{ appraiseText: yields.appraiseText } satisfies MarketAppraiseState}
        replace={replace}
        onClick={onNavigate}
        className={buttonClassName({ size: 'sm' })}
      >
        {t('market.itemDetail.whatToDo.compareReprocess')}
      </Link>
    </Option>
  );
}
