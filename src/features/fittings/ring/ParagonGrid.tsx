import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DesignReport } from '@neocomdesk/eve-ship-hologram';
import {
  Button,
  LoadFailedState,
  SearchInput,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
} from '@/components/ui';
import { cx } from '@/lib/cx';
import { countdownLead } from '@/lib/duration';
import { typeRenderUrl } from '@/lib/eveImages';
import { formatCompactNumber } from '@/lib/compactNumber';
import type { Translate } from '@/lib/translate';
import { useAsyncLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useNow } from '@/lib/useNow';
import { usePlexPrice } from '@/features/market/plexPrice';
import { loadSkinrColors } from '@/sde/loadSde';
import { loadParagonShip, type ParagonDesign } from '../paragonHub';
import {
  bestListing,
  designProblem,
  designSwatch,
  endsSoon,
  matchingDesigns,
  sortedDesigns,
  type DesignListing,
  type DesignOrder,
} from './paragonDesigns';
import { PREVIEW_CLASS, PreviewTileGrid, type PreviewTile } from './PreviewTileGrid';
import { SEARCH_FROM } from './SkinGrid';

const ORDERS: readonly DesignOrder[] = ['newest', 'cheapest'];

const priceText = (t: Translate, { price: { currency, amount } }: DesignListing) =>
  t(`fittings.ring.hub.${currency}`, { amount: formatCompactNumber(amount) });

const timeLeft = (t: Translate, { expires }: DesignListing, now: number) =>
  t('fittings.ring.hub.left', { duration: countdownLead((expires - now) / 1000) });

export interface DesignPreview {
  design: ParagonDesign | null;
  report: DesignReport | null;
  wearing: boolean;
  onPreview: (design: ParagonDesign | null) => void;
}

interface ParagonGridProps extends DesignPreview {
  typeId: number;
  own: Pick<PreviewTile<string | null>, 'name' | 'preview'>;
}

async function readShip(typeId: number): Promise<ParagonDesign[]> {
  const designs = await loadParagonShip(typeId);
  if (designs === null) throw new Error('paragon-hub');
  return designs;
}

export function ParagonGrid({ typeId, own, design, report, wearing, onPreview }: ParagonGridProps) {
  const { t } = useTranslation();
  const now = useNow();
  const load = useKeyedLoad(
    String(typeId),
    useCallback(() => readShip(typeId), [typeId])
  );
  const colors = useAsyncLoad(loadSkinrColors).data;
  const [query, setQuery] = useState('');
  const [order, setOrder] = useState<DesignOrder>('newest');
  const designs = load.data ?? [];
  const currencies = new Set(
    designs.flatMap(({ listings }) => listings.map(({ price }) => price.currency))
  );
  const plexPrice = usePlexPrice(currencies.size > 1);

  if (load.status === 'failed') return <LoadFailedState onRetry={load.retry} />;
  if (load.status !== 'ready')
    return (
      <div className="flex justify-center py-6">
        <Spinner size="md" showLabel label={t('common.loadingEllipsis')} />
      </div>
    );

  const matches = sortedDesigns(matchingDesigns(designs, query), order, plexPrice);
  const tiles: PreviewTile<string | null>[] = matches.map((item) => {
    const listing = bestListing(item, plexPrice);
    return {
      key: item.id,
      id: item.id,
      name: item.name || t('fittings.ring.hub.unnamed'),
      preview: (
        <span
          aria-hidden="true"
          className={cx(PREVIEW_CLASS, 'bg-panel-2 bg-cover bg-center')}
          style={
            colors && { backgroundImage: designSwatch(item, colors, typeRenderUrl(typeId, 128)) }
          }
        />
      ),
      detail: (
        <span className="mt-auto flex flex-wrap justify-between gap-x-1 text-[0.6875rem] text-text-dim tabular-nums">
          {priceText(t, listing)}
          {endsSoon(listing, now) && (
            <span className="text-warning">{timeLeft(t, listing, now)}</span>
          )}
        </span>
      ),
    };
  });
  if (query.trim() === '') tiles.unshift({ key: 'own', id: null, ...own });

  return (
    <div className="space-y-2">
      {designs.length >= SEARCH_FROM && (
        <div className="flex gap-2">
          <SearchInput
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={t('fittings.ring.hub.search')}
            placeholder={t('fittings.ring.hub.search')}
            className="min-w-0 flex-1"
          />
          <Select value={order} onValueChange={(next) => setOrder(next as DesignOrder)}>
            <SelectTrigger aria-label={t('fittings.ring.hub.sort')} className="shrink-0">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ORDERS.map((option) => (
                <SelectItem key={option} value={option}>
                  {t(`fittings.popular.sort.${option}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {tiles.length === 0 && (
        <p role="status" className="text-sm text-text-dim">
          {t('fittings.ring.hub.noMatch')}
        </p>
      )}
      <PreviewTileGrid
        label={t('fittings.ring.hub.title')}
        tiles={tiles}
        current={design?.id ?? null}
        onPick={(id) => onPreview(designs.find((item) => item.id === id) ?? null)}
        busy={wearing}
        footed
      />
      {design && (
        <PreviewNote
          design={design}
          listing={bestListing(design, plexPrice)}
          report={report}
          now={now}
          onRetry={() => onPreview(design)}
        />
      )}
    </div>
  );
}

function PreviewNote({
  design,
  listing,
  report,
  now,
  onRetry,
}: {
  design: ParagonDesign;
  listing: DesignListing;
  report: DesignReport | null;
  now: number;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const problem = designProblem(report);
  return (
    <div className="sticky -bottom-3 -mx-3 -mb-3 border-t border-line bg-panel px-3 py-2 text-xs">
      <p className="flex justify-between gap-3">
        <bdi className="min-w-0 truncate font-semibold">
          {design.name || t('fittings.ring.hub.unnamed')}
        </bdi>
        <span className="shrink-0 tabular-nums">
          {priceText(t, listing)} · {timeLeft(t, listing, now)}
        </span>
      </p>
      {report?.result !== 'refused' && (
        <p className="text-text-dim">{t('fittings.ring.hub.previewOnly')}</p>
      )}
      <div role="status">
        {problem && (
          <p className="mt-1 flex items-center justify-between gap-3 text-warning">
            {t(`fittings.ring.hub.problem.${problem.text}`)}
            {problem.canRetry && (
              <Button size="sm" className="shrink-0" onClick={onRetry}>
                {t('common.retry')}
              </Button>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
