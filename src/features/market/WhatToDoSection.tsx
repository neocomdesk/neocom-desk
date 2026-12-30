import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useInRouterContext, useLocation } from 'react-router-dom';
import { Button, IskAmount } from '@/components/ui';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { encodeAppraisalList } from '@/engine/market/appraisalListCode';
import { marketLinkParams } from '@/engine/market/urlState';
import { approxIsk } from '@/features/campaigns/turnInContent';
import { TurnInDetail, TurnInFigureButton } from '@/features/campaigns/TurnInDetail';
import { useTurnInOffers } from '@/features/campaigns/useTurnIns';
import { loadTypeNames } from '@/features/character/typeNames';
import { ItemInfoLink } from '@/features/entities';
import { lpStorePath } from '@/features/loyalty/lpStorePath';
import { loadLpStoreSnapshot, offersRequiring } from '@/features/loyalty/lpStoreSnapshot';
import { formatCount } from '@/lib/formatCount';
import { marketIskDecimals } from '@/lib/isk';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { COMPARED_HUBS, type TradeHub } from '@/market/hubs';
import { loadReprocessing } from '@/sde/loadSde';
import { loadLpCorporations } from '@/sde/loadMarketSde';
import { APPRAISAL_LIST_PARAM } from './useAppraisalListUrl';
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
  if (!inRouter) return <UsedInSection typeId={typeId} onNavigate={onNavigate} />;
  return (
    <section className="space-y-3">
      <h3 className={`${eyebrowClassName} border-b border-line pb-1`}>
        {t('market.itemDetail.whatToDo.title')}
      </h3>
      <dl className="space-y-3 text-xs empty:hidden">
        {tradable && <SellRow typeId={typeId} itemName={itemName} {...leave} />}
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
  const { search } = useLocation();
  const items = useMemo(() => [{ typeId, itemName }], [typeId, itemName]);
  const { hubs, jumps } = useCompareHubs(items, true);
  const quotes = COMPARED_HUBS.map((hub) => ({
    hub,
    price: hubs[hub.id].prices.get(typeId),
  }));
  const loading = COMPARED_HUBS.some((hub) => hubs[hub.id].loading);
  const buys = quotes
    .flatMap(({ hub, price }) => (price?.buyMax ? [{ hub, isk: price.buyMax }] : []))
    .sort((a, b) => b.isk - a.isk);
  const sells = quotes
    .flatMap(({ hub, price }) => (price?.sellMin ? [{ hub, isk: price.sellMin }] : []))
    .sort((a, b) => b.isk - a.isk);
  const shown = buys.length > 0 ? buys : sells;
  const label =
    buys.length > 0 || sells.length === 0
      ? t('market.itemDetail.whatToDo.sellNow')
      : t('market.itemDetail.whatToDo.sellOrder');

  if (loading) return <ActionRow label={label}>…</ActionRow>;
  if (shown.length === 0) {
    const unreachable = COMPARED_HUBS.some((hub) => hubs[hub.id].unreachable);
    return (
      <ActionRow label={label}>
        <span className="text-text-dim">
          {t(
            unreachable
              ? 'market.itemDetail.whatToDo.pricesUnavailable'
              : 'market.itemDetail.whatToDo.noOrders'
          )}
        </span>
      </ActionRow>
    );
  }
  return (
    <ActionRow label={label}>
      <ul>
        {shown.map(({ hub, isk }, index) => (
          <li key={hub.id} className="flex items-baseline justify-between gap-3">
            <span className="min-w-0">
              <Link
                to={`/market/browser?${new URLSearchParams(marketLinkParams(typeId, search, hub.id)).toString()}`}
                replace={replace}
                onClick={onNavigate}
                className={inlineLinkClassName}
              >
                {hub.systemName}
              </Link>
              {jumps[hub.id] !== null && (
                <span className="ml-2 text-text-dim">
                  {t('market.itemDetail.whatToDo.jumps', { count: jumps[hub.id] ?? 0 })}
                </span>
              )}
            </span>
            <span className={index === 0 ? 'tabular-nums text-isk-pos' : 'tabular-nums text-text'}>
              <IskAmount value={isk} decimals={marketIskDecimals(isk)} />
            </span>
          </li>
        ))}
      </ul>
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
  const uses = offersRequiring(read.cached?.data.rows ?? [], typeId);
  if (uses.length === 0) return [];
  const [corporations, names] = await Promise.all([
    loadLpCorporations(),
    loadTypeNames(uses.map((use) => use.productTypeId)),
  ]);
  const corpNames = new Map(corporations.map((corp) => [corp.id, corp.name]));
  const products = new Map<string, LpProduct>();
  for (const use of uses) {
    const corpName = corpNames.get(use.corporationId);
    const productName = names.get(use.productTypeId);
    if (!corpName || !productName) continue;
    const key = `${use.productTypeId}:${use.quantity}`;
    const product = products.get(key) ?? { ...use, key, productName, stores: [] };
    product.stores.push({ ...use, corpName });
    products.set(key, product);
  }
  for (const product of products.values()) {
    product.stores.sort((a, b) => a.corpName.localeCompare(b.corpName));
  }
  return [...products.values()].sort((a, b) => a.productName.localeCompare(b.productName));
}

interface LpProduct {
  key: string;
  productTypeId: number;
  productName: string;
  quantity: number;
  stores: { corporationId: number; offerId: number; corpName: string }[];
}

function LpStoreRow({ typeId, onNavigate, replace }: { typeId: number } & LeaveProps) {
  const { t } = useTranslation();
  const load = useCallback(() => loadLpUses(typeId), [typeId]);
  const products = useKeyedLoad(String(typeId), load).data ?? [];
  const [expandedFor, setExpandedFor] = useState<number | null>(null);
  if (products.length === 0) return null;
  const expanded = expandedFor === typeId;
  const visible = expanded ? products : products.slice(0, LP_PRODUCTS_SHOWN);
  const offerCount = products.reduce((sum, product) => sum + product.stores.length, 0);
  const truncated =
    !expanded &&
    (products.length > LP_PRODUCTS_SHOWN ||
      products.some((product) => product.stores.length > LP_STORES_SHOWN));
  return (
    <ActionRow label={t('market.itemDetail.whatToDo.lpStores')}>
      <ul className="space-y-1.5">
        {visible.map((product) => (
          <li key={product.key}>
            <p className="text-text-dim">
              {t('market.itemDetail.whatToDo.lpTakes', { count: product.quantity })}
              {' → '}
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
          {t('market.itemDetail.whatToDo.showAll', { count: offerCount })}
        </Button>
      )}
    </ActionRow>
  );
}

async function loadYield(typeId: number, itemName: string) {
  const entry = (await loadReprocessing())[String(typeId)];
  if (!entry || entry.materials.length === 0) return null;
  const [names, list] = await Promise.all([
    loadTypeNames(entry.materials.map((material) => material.typeID)),
    encodeAppraisalList(`${itemName}\t${entry.portionSize}`),
  ]);
  return {
    portionSize: entry.portionSize,
    materials: entry.materials.map((material) => ({
      ...material,
      name: names.get(material.typeID) ?? String(material.typeID),
    })),
    listCode: list.ok ? list.code : null,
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
  const yields = useKeyedLoad(`${typeId}:${itemName}`, load).data ?? null;
  if (yields === null) return null;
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
      {yields.listCode !== null && (
        <p>
          <Link
            to={`/market/appraisal?${new URLSearchParams({ [APPRAISAL_LIST_PARAM]: yields.listCode }).toString()}`}
            replace={replace}
            onClick={onNavigate}
            className={inlineLinkClassName}
          >
            {t('market.itemDetail.whatToDo.compareReprocess')}
          </Link>
        </p>
      )}
    </ActionRow>
  );
}
