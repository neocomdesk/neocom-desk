import { useCallback, useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import {
  buttonClassName,
  Button,
  Checkbox,
  DataAgeBadge,
  DataTable,
  EmptyState,
  IncompleteNotice,
  IskAmount,
  Panel,
  Spinner,
  TypeIcon,
  type DataTableColumn,
} from '@/components/ui';
import { percentVsPaid } from '@/engine/market/paidVsPrice';
import { actionableZone, type PriceZone } from '@/engine/market/priceZones';
import { loadStockCostBases } from '@/features/assets/stockCostBasis';
import { useNotificationAsk } from '@/features/notifications/useNotificationAsk';
import {
  characterEventPrefs,
  isEventEnabledFor,
  setMutedForCharacters,
  useNotificationPreferences,
} from '@/features/notifications/preferences';
import { getTradeHub, DEFAULT_TRADE_HUB } from '@/market/hubs';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { formatVsMedianPct } from './format';
import { useHubFor } from './hub';
import { MarketItemLink } from './MarketItemLink';
import { loadPriceZoneItems, type PriceZoneItem } from './priceZonesData';

interface ZoneRow extends PriceZoneItem {
  reading: NonNullable<PriceZoneItem['reading']>;
  paid: number | null;
  vsPaid: number | null;
}

const ALERT = { kind: 'event', eventId: 'priceZoneEntered' } as const;

async function loadZones(characterId: number, hubId: string) {
  const hub = getTradeHub(hubId) ?? DEFAULT_TRADE_HUB;
  const result = await loadPriceZoneItems(characterId, hub);
  const inZone = (zone: PriceZone) =>
    result.items.filter(
      (item): item is PriceZoneItem & { reading: ZoneRow['reading'] } =>
        actionableZone(item.reading?.state ?? null, item.pinned, item.held > 0) === zone
    );
  const low = inZone('low');
  const high = inZone('high');
  const bases = await loadStockCostBases(
    characterId,
    high.map((item) => ({ type_id: item.typeId, quantity: item.held }))
  ).catch(() => new Map<number, { unitCost: number }>());
  return {
    ...result,
    hub,
    low: low.map((item): ZoneRow => ({ ...item, paid: null, vsPaid: null })),
    high: high.map((item): ZoneRow => {
      const paid = bases.get(item.typeId)?.unitCost ?? null;
      return {
        ...item,
        paid,
        vsPaid: paid === null ? null : percentVsPaid(item.reading.price, paid),
      };
    }),
    quiet: result.items.filter((item) => item.reading !== null).length - low.length - high.length,
    thin: result.items.filter((item) => item.reading === null).length - result.unread,
  };
}

function AlertToggle({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const hydrated = useHydratedStore(useNotificationPreferences);
  const prefs = useNotificationPreferences((state) => state.value);
  const { permission, enable } = useNotificationAsk(true);
  const events = characterEventPrefs(prefs, characterId);
  const on =
    isEventEnabledFor(events, ALERT.eventId, 'feed') ||
    isEventEnabledFor(events, ALERT.eventId, 'browser');

  function change(next: boolean) {
    void setMutedForCharacters([characterId], ALERT, !next);
    if (next && permission === 'default') void enable();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <label className="inline-flex cursor-pointer items-center gap-2 text-xs touch:min-h-9">
        <Checkbox
          checked={on}
          disabled={!hydrated || !prefs.masterEnabled}
          onChange={(event) => change(event.target.checked)}
        />
        {t('market.zones.alert')}
      </label>
      {!prefs.masterEnabled && (
        <Link to="/settings/notifications" className={cx(inlineLinkClassName, 'text-xs')}>
          {t('market.zones.alertsOff')}
        </Link>
      )}
    </div>
  );
}

function useZoneColumns(hubId: string, held: boolean): DataTableColumn<ZoneRow>[] {
  const { t } = useTranslation();
  return useMemo(() => {
    const columns: DataTableColumn<ZoneRow>[] = [
      {
        id: 'item',
        header: t('market.hauling.columns.item'),
        primary: true,
        sortValue: (row) => row.name,
        render: (row) => (
          <span className="flex min-w-0 items-center gap-2">
            <TypeIcon typeId={row.typeId} size={32} className="size-6 shrink-0 max-sm:hidden" />
            <MarketItemLink typeId={row.typeId} hubId={hubId}>
              {row.name}
            </MarketItemLink>
          </span>
        ),
      },
      {
        id: 'price',
        header: t('market.zones.price'),
        align: 'right',
        cardCorner: true,
        sortValue: (row) => row.reading.price,
        render: (row) => <IskAmount value={row.reading.price} />,
      },
      {
        id: 'vsMedian',
        header: t('market.zones.vsMedian'),
        align: 'right',
        stackAffix: { after: ` ${t('market.zones.vsMedian')}` },
        sortValue: (row) => row.reading.pct,
        render: (row) => formatVsMedianPct(row.reading.pct),
      },
    ];
    if (held) {
      columns.push(
        {
          id: 'held',
          header: t('market.zones.held'),
          align: 'right',
          stackAffix: { before: `${t('market.zones.held')} ` },
          sortValue: (row) => row.held,
          render: (row) => formatCount(row.held),
        },
        {
          id: 'paid',
          header: t('market.zones.paid'),
          align: 'right',
          stackAffix: { before: `${t('market.zones.paid')} ` },
          sortValue: (row) => row.paid ?? undefined,
          render: (row) =>
            row.paid === null ? <span data-dense-omit /> : <IskAmount value={row.paid} />,
        },
        {
          id: 'vsPaid',
          header: t('market.zones.vsPaid'),
          align: 'right',
          stackAffix: { after: ` ${t('market.zones.vsPaid')}` },
          sortValue: (row) => row.vsPaid ?? undefined,
          render: (row) =>
            row.vsPaid === null ? (
              <span data-dense-omit />
            ) : (
              <span
                className={cx(row.vsPaid > 0 && 'text-isk-pos', row.vsPaid < 0 && 'text-isk-neg')}
              >
                {formatVsMedianPct(row.vsPaid)}
              </span>
            ),
        }
      );
    }
    columns.push({
      id: 'range',
      header: t('market.zones.range'),
      align: 'right',
      stackAffix: { before: `${t('market.zones.range')} ` },
      render: (row) => (
        <span className="whitespace-nowrap">
          <IskAmount value={row.reading.low} /> – <IskAmount value={row.reading.high} />
        </span>
      ),
    });
    return columns;
  }, [t, hubId, held]);
}

function ZoneTable({
  title,
  source,
  empty,
  emptyAction,
  rows,
  hubId,
  held,
}: {
  title: string;
  source: string;
  empty: string;
  emptyAction?: ReactNode;
  rows: ZoneRow[];
  hubId: string;
  held: boolean;
}) {
  const columns = useZoneColumns(hubId, held);
  return (
    <Panel title={title} meta={source} padded={rows.length === 0}>
      {rows.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <EmptyState variant="inline" title={empty} />
          {emptyAction}
        </div>
      ) : (
        <DataTable
          label={title}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.typeId}
          density="compact"
          stackLayout="dense"
          defaultSort={{ columnId: 'vsMedian', direction: held ? 'desc' : 'asc' }}
        />
      )}
    </Panel>
  );
}

export function PriceZonesPanel({ characterId }: { characterId: number }) {
  const { t } = useTranslation();
  const { hubId, hydrated } = useHubFor('market');
  const load = useCallback(() => loadZones(characterId, hubId), [characterId, hubId]);
  const { data, status, retry } = useKeyedLoad(hydrated ? `${characterId}:${hubId}` : null, load);

  if (status === 'failed') {
    return (
      <EmptyState
        title={t('market.zones.error')}
        action={<Button onClick={retry}>{t('common.retry')}</Button>}
      />
    );
  }
  if (!data) return <Spinner block="panel" label={t('common.loading')} />;

  const unread = data.unread > 0 ? t('market.zones.unread', { count: data.unread }) : null;
  const counts = [
    data.total > data.checked
      ? t('market.zones.capped', { checked: data.checked, total: data.total })
      : t('market.zones.checked', { count: data.checked }),
    data.quiet > 0 ? t('market.zones.quiet', { count: data.quiet }) : null,
    data.thin > 0 ? t('market.zones.thin', { count: data.thin }) : null,
  ].filter((line) => line !== null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-text-dim">
            {t('market.zones.basis', { region: data.regionName })}
          </p>
          {data.fetchedAt !== null && <DataAgeBadge date={new Date(data.fetchedAt)} />}
        </div>
        <AlertToggle characterId={characterId} />
      </div>
      {unread !== null && (
        <IncompleteNotice
          hint={unread}
          action={
            <Button size="sm" onClick={retry}>
              {t('common.retry')}
            </Button>
          }
        />
      )}
      <ZoneTable
        title={t('market.zones.lowTitle')}
        source={t('market.zones.lowSource')}
        empty={
          data.pinnedCount === 0
            ? t('market.zones.lowNoPins')
            : (unread ?? t('market.zones.lowEmpty'))
        }
        emptyAction={
          data.pinnedCount === 0 ? (
            <Link to="/market/browser" className={buttonClassName({ size: 'sm' })}>
              {t('market.zones.browse')}
            </Link>
          ) : undefined
        }
        rows={data.low}
        hubId={data.hub.id}
        held={false}
      />
      <ZoneTable
        title={t('market.zones.highTitle')}
        source={t('market.zones.highSource')}
        empty={
          data.assetsRead ? (unread ?? t('market.zones.highEmpty')) : t('market.zones.noAssets')
        }
        rows={data.high}
        hubId={data.hub.id}
        held
      />
      <p className="text-xs text-text-dim">{counts.join(' · ')}</p>
    </div>
  );
}
