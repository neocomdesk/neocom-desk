import { useCallback, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { SkinChoice } from '@neocomdesk/eve-ship-hologram';
import { Caret } from '@/components/ui';
import { gripHitAreaClassName, inlineLinkClassName } from '@/components/ui/controlStyles';
import type { SkinOffer } from '@/engine/fittings/skinOffers';
import { marketLinkParams } from '@/engine/market/urlState';
import { lpStorePath } from '@/features/loyalty/lpStorePath';
import { useHubFor } from '@/features/market/hub';
import { cx } from '@/lib/cx';
import { formatCompactNumber } from '@/lib/compactNumber';
import { formatCount } from '@/lib/formatCount';
import type { Translate } from '@/lib/translate';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { DEFAULT_TRADE_HUB, getTradeHub, type TradeHub } from '@/market/hubs';
import { loadSkinOffers } from '../skinOfferSources';
import { PreviewStrip } from './PreviewStrip';

const lineClassName = 'flex items-center justify-between gap-3';
const actionClassName = cx(inlineLinkClassName, gripHitAreaClassName, 'shrink-0');

function offerPath(offer: SkinOffer): string {
  switch (offer.kind) {
    case 'market':
      return `/market/browser?${new URLSearchParams(marketLinkParams(offer.typeId, '', offer.hubId))}`;
    case 'contract':
      return `/contracts/search/items?items.type=${offer.typeId}&items.hideAuctions=1`;
    case 'lp':
      return lpStorePath(offer.corporationId, offer.offerId);
  }
}

function priceText(t: Translate, offer: SkinOffer, hub: TradeHub): string {
  const isk = t('fittings.ring.hub.isk', { amount: formatCompactNumber(offer.isk) });
  switch (offer.kind) {
    case 'market':
      return offer.hubId === hub.id
        ? t('fittings.ring.buy.market', { price: isk })
        : t('fittings.ring.buy.marketIn', {
            price: isk,
            hub: getTradeHub(offer.hubId)?.systemName,
          });
    case 'contract':
      return t('fittings.ring.buy.contract', { price: isk });
    case 'lp':
      return t('fittings.ring.buy.lp', {
        price: [
          t('fittings.ring.buy.lpAmount', { amount: formatCount(offer.lp) }),
          offer.isk > 0 && isk,
          offer.turnIns && t('fittings.ring.buy.items'),
        ]
          .filter(Boolean)
          .join(' + '),
        corp: offer.corpName,
      });
  }
}

function offerText(t: Translate, offer: SkinOffer, hub: TradeHub): string {
  const price = priceText(t, offer, hub);
  return offer.days === undefined
    ? price
    : `${price} · ${t('fittings.ring.buy.days', { count: offer.days })}`;
}

function OfferLine({ offer, hub }: { offer: SkinOffer; hub: TradeHub }) {
  const { t } = useTranslation();
  const text = offerText(t, offer, hub);
  return (
    <span className={cx(lineClassName, 'touch:min-h-9')}>
      <span className="min-w-0 tabular-nums">{text}</span>
      <Link
        to={offerPath(offer)}
        aria-label={t('fittings.ring.buy.openOffer', { offer: text })}
        className={actionClassName}
      >
        {t('fittings.ring.buy.open')}
      </Link>
    </span>
  );
}

export function SkinOfferStrip({ typeId, skin }: { typeId: number; skin: SkinChoice }) {
  const { t } = useTranslation();
  const { hubId, hydrated } = useHubFor('fittings');
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const { materialSetId, name } = skin;
  const load = useKeyedLoad(
    `${typeId}:${materialSetId}:${hub.id}`,
    useCallback(() => loadSkinOffers(typeId, materialSetId, hub), [typeId, materialSetId, hub]),
    !hydrated
  );
  const [open, setOpen] = useState(false);
  const listId = useId();
  const [best, ...others] = load.data?.offers ?? [];
  const incomplete = load.status === 'failed' || load.data?.incomplete === true;
  return (
    <PreviewStrip
      label={name}
      problem={incomplete ? t(`fittings.ring.buy.${best ? 'someUnread' : 'unread'}`) : null}
      onRetry={load.retry}
    >
      <p className={cx(lineClassName, others.length > 0 && 'touch:min-h-9')}>
        <bdi className="min-w-0 truncate font-semibold">{name}</bdi>
        {others.length > 0 && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((shown) => !shown)}
            className={cx(actionClassName, 'inline-flex items-center')}
          >
            <Caret expanded={open} />
            {t('fittings.ring.buy.more', { total: others.length })}
          </button>
        )}
      </p>
      <div role="status">
        {best ? (
          <OfferLine offer={best} hub={hub} />
        ) : (
          !incomplete && (
            <span className={cx(lineClassName, 'text-text-dim touch:min-h-9')}>
              {t(`fittings.ring.buy.${load.status === 'ready' ? 'none' : 'loading'}`)}
            </span>
          )
        )}
      </div>
      {open && (
        <ul id={listId}>
          {others.map((offer) => (
            <li key={offerPath(offer)}>
              <OfferLine offer={offer} hub={hub} />
            </li>
          ))}
        </ul>
      )}
    </PreviewStrip>
  );
}
