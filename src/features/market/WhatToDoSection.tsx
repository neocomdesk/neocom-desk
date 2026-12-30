import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useInRouterContext } from 'react-router-dom';
import { Button, IskAmount, ValueList, ValueRow } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { ALL_REGIONS } from '@/engine/market/locationMode';
import { buildMarketParams } from '@/engine/market/urlState';
import { approxIsk } from '@/features/campaigns/turnInContent';
import { TurnInDetail, TurnInFigureButton } from '@/features/campaigns/TurnInDetail';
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
import { marketIskDecimals } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { COMPARED_HUBS, type TradeHub } from '@/market/hubs';
import { loadReprocessing } from '@/sde/loadSde';
import { loadLpCorporations } from '@/sde/loadMarketSde';
import type { MarketAppraiseState } from '@/lib/shortcuts';
import { buildCompareHubRows } from './compareHubsRows';
import { MarketItemLink } from './MarketItemLink';
import { useCompareHubs } from './useCompareHubs';
import { UsedInSection } from './UsedInSection';

export const LP_PRODUCTS_SHOWN = 5;
export const LP_STORES_SHOWN = 4;

interface LeaveProps {
  onNavigate: () => void;
  replace: boolean;
}

export function WhatToDoSection({
  typeId,
  itemName,
  hub,
  tradable,
  onNavigate,
  replace,
}: {
  typeId: number;
  itemName: string;
  hub: TradeHub;
  tradable: boolean;
} & LeaveProps) {
  const { t } = useTranslation();
  const inRouter = useInRouterContext();
  const leave = { onNavigate, replace };
  if (!inRouter || !tradable) return <UsedInSection typeId={typeId} onNavigate={onNavigate} />;
  return (
    <section className="space-y-3">
      <h3 className={`${eyebrowClassName} border-b border-line pb-1`}>
        {t('market.itemDetail.whatToDo.title')}
      </h3>
      <dl className="space-y-3 text-xs empty:hidden">
        <SellRow typeId={typeId} itemName={itemName} {...leave} />
        <TurnInRow typeId={typeId} itemName={itemName} hub={hub} />
        <LpStoreRow typeId={typeId} {...leave} />
        <ReprocessRow typeId={typeId} itemName={itemName} {...leave} />
      </dl>
      <UsedInSection typeId={typeId} onNavigate={onNavigate} />
    </section>
  );
}

function ActionRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-3">
      <dt className="font-semibold text-text">{label}</dt>
      <dd className="min-w-0 space-y-0.5">{children}</dd>
    </div>
  );
}

function SellRow({
  typeId,
  itemName,
  onNavigate,
  replace,
}: { typeId: number; itemName: string } & LeaveProps) {
  const { t } = useTranslation();
  const items = useMemo(() => [{ typeId, itemName }], [typeId, itemName]);
  const hubsData = useCompareHubs(items, true);
  const [row] = buildCompareHubRows(items, hubsData);
  const best = (side: 'buy' | 'sell') =>
    COMPARED_HUBS.flatMap((hub) => {
      const isk = row.quotes[hub.id][side];
      return isk ? [{ hub, isk }] : [];
    }).sort((a, b) => b.isk - a.isk);
  const buys = best('buy');
  const sells = best('sell');
  const shown = buys.length > 0 ? buys : sells;
  const label =
    buys.length > 0 || sells.length === 0
      ? t('market.itemDetail.whatToDo.sellNow')
      : t('market.itemDetail.whatToDo.sellOrder');

  if (COMPARED_HUBS.some((hub) => row.quotes[hub.id].loading)) {
    return <ActionRow label={label}>…</ActionRow>;
  }
  return (
    <ActionRow label={label}>
      {shown.length === 0 ? (
        <p className="text-text-dim">
          {t(
            COMPARED_HUBS.some((hub) => row.unreachable[hub.id])
              ? 'market.itemDetail.whatToDo.pricesUnavailable'
              : 'market.itemDetail.whatToDo.noOrders'
          )}
        </p>
      ) : (
        <ValueList variant="plain" className="text-xs">
          {shown.map(({ hub, isk }, index) => {
            const jumps = hubsData.jumps[hub.id];
            return (
              <ValueRow
                key={hub.id}
                label={
                  <MarketItemLink
                    typeId={typeId}
                    hubId={hub.id}
                    replace={replace}
                    onClick={onNavigate}
                    className={inlineLinkClassName}
                  >
                    {hub.systemName}
                  </MarketItemLink>
                }
                note={
                  jumps === null ? null : t('market.itemDetail.whatToDo.jumps', { count: jumps })
                }
                value={<IskAmount value={isk} decimals={marketIskDecimals(isk)} />}
                tone={index === 0 ? 'success' : 'default'}
              />
            );
          })}
        </ValueList>
      )}
      {shown.length > 0 && COMPARED_HUBS.some((hub) => row.unreachable[hub.id]) && (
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
    </ActionRow>
  );
}

function TurnInRow({ typeId, itemName, hub }: { typeId: number; itemName: string; hub: TradeHub }) {
  const { t } = useTranslation();
  const offer = useTurnInOffers(hub).data?.offerFor(typeId) ?? null;
  if (offer === null) return null;
  return (
    <ActionRow label={t('market.itemDetail.whatToDo.turnIn')}>
      <p className="text-text">
        {offer.campaignTitle}
        {offer.systemName !== null && ` · ${offer.systemName}`}
      </p>
      <TurnInDetail
        name={itemName}
        offer={offer}
        trigger={
          <TurnInFigureButton name={itemName}>{approxIsk(offer.totalPerItem)}</TurnInFigureButton>
        }
      />
    </ActionRow>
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

function LpStoreRow({ typeId, onNavigate, replace }: { typeId: number } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadLpUses(typeId), [typeId]);
  const { data, status } = useKeyedLoad(String(typeId), load);
  const products = data ?? [];
  const [expandedFor, setExpandedFor] = useState<number | null>(null);
  if (status === 'failed') {
    return (
      <ActionRow label={t('market.itemDetail.whatToDo.lpStores')}>
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.lpUnavailable')}</p>
      </ActionRow>
    );
  }
  if (products.length === 0) return null;
  const expanded = expandedFor === typeId;
  const visible = expanded ? products : products.slice(0, LP_PRODUCTS_SHOWN);
  const storeCount = products.reduce((sum, product) => sum + product.stores.length, 0);
  const truncated =
    !expanded &&
    (products.length > LP_PRODUCTS_SHOWN ||
      products.some((product) => product.stores.length > LP_STORES_SHOWN));
  return (
    <ActionRow label={t('market.itemDetail.whatToDo.lpStores')}>
      <ul className="space-y-1.5">
        {visible.map((product) => (
          <li key={`${product.productTypeId}:${product.quantity}`}>
            <p className="text-text-dim">
              {t('market.itemDetail.whatToDo.lpTakes', { count: product.quantity })}{' '}
              <ItemInfoLink typeId={product.productTypeId}>{product.productName}</ItemInfoLink>
            </p>
            <p className="text-text-dim">
              {(expanded ? product.stores : product.stores.slice(0, LP_STORES_SHOWN)).map(
                (store, index) => (
                  <span key={store.corporationId}>
                    {index > 0 && ' · '}
                    <Link
                      to={lpStorePath(store.corporationId, store.offerId)}
                      replace={replace}
                      onClick={onNavigate}
                      className={inlineLinkClassName}
                    >
                      {store.corpName}
                    </Link>
                  </span>
                )
              )}
              {!expanded && product.stores.length > LP_STORES_SHOWN && ' · …'}
            </p>
          </li>
        ))}
      </ul>
      {truncated && (
        <Button size="sm" variant="ghost" onClick={() => setExpandedFor(typeId)}>
          {t('market.itemDetail.whatToDo.showAll', { count: storeCount })}
        </Button>
      )}
    </ActionRow>
  );
}

async function loadYield(typeId: number, itemName: string) {
  const entry = (await loadReprocessing())[String(typeId)];
  if (!entry || entry.materials.length === 0) return null;
  const names = await loadTypeNames(entry.materials.map((material) => material.typeID));
  return {
    portionSize: entry.portionSize,
    appraiseText: `${itemName}\t${entry.portionSize}`,
    materials: entry.materials.map((material) => ({
      ...material,
      name: names.get(material.typeID) ?? String(material.typeID),
    })),
  };
}

function ReprocessRow({
  typeId,
  itemName,
  onNavigate,
  replace,
}: { typeId: number; itemName: string } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadYield(typeId, itemName), [typeId, itemName]);
  const { data: yields, status } = useKeyedLoad(`${typeId}:${itemName}`, load);
  if (status === 'failed') {
    return (
      <ActionRow label={t('market.itemDetail.whatToDo.reprocess')}>
        <p className="text-text-dim">{t('market.itemDetail.whatToDo.reprocessUnavailable')}</p>
      </ActionRow>
    );
  }
  if (!yields) return null;
  return (
    <ActionRow label={t('market.itemDetail.whatToDo.reprocess')}>
      <p className="text-text-dim">
        {t('market.itemDetail.whatToDo.reprocessBatch', { count: yields.portionSize })}{' '}
        {yields.materials.map((material, index) => (
          <span key={material.typeID}>
            {index > 0 && ' · '}
            <ItemInfoLink typeId={material.typeID}>{material.name}</ItemInfoLink> ×
            {formatCount(material.quantity)}
          </span>
        ))}
      </p>
      <p>
        <Link
          to="/market/appraisal"
          state={{ appraiseText: yields.appraiseText } satisfies MarketAppraiseState}
          replace={replace}
          onClick={onNavigate}
          className={inlineLinkClassName}
        >
          {t('market.itemDetail.whatToDo.compareReprocess')}
        </Link>
      </p>
    </ActionRow>
  );
}
