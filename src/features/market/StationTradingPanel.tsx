import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  DataAgeBadge,
  DataTable,
  EmptyState,
  IconButton,
  IskAmount,
  IskInput,
  Modal,
  Panel,
  Spinner,
  TypeIcon,
  type DataTableColumn,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { BASE_ORDER_SLOTS } from '@/engine/market/orderSlots';
import { stationTradeSlots } from '@/engine/market/stationTrade';
import { formatNumber } from '@/lib/numberLocale';
import { formatMonthDay } from '@/lib/timestamp';
import { MINUTE_MS } from '@/lib/age';
import { marketIskDecimals } from '@/lib/isk';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { COMPARED_HUBS } from '@/market/hubs';
import { useIsPhone } from '@/lib/useIsPhone';
import { loadMarketTypesById } from '@/sde/marketTypesById';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadHaulingBooks } from './haulingBooks';
import { plannedSlots, slotLimitAfterEdit, useHaulingSlotLimit } from './haulingSlotLimit';
import { HaulingSlotCountEdit } from './HaulingSlotCountEdit';
import { useHubFor } from './hub';
import { HubField } from './HubMenu';
import { MarketItemLink } from './MarketItemLink';
import {
  isThinHub,
  loadHubFills,
  stationTradeRows,
  type StationTradeViewRow,
} from './stationTradingData';
import { useStationTradingPref } from './stationTradingPref';
import { useHaulingFees } from './useHaulingScan';
import { useOrderSlots } from './useOrderSlots';

const REREAD_MS = 10 * MINUTE_MS;

function perDay(value: number): string {
  return formatNumber(Number(value.toFixed(value >= 10 ? 0 : 1)));
}

export function StationTradingPanel({ viewSwitch }: { viewSwitch?: React.ReactNode }) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const characterId = useActiveCharacter((state) => state.activeCharacterId);

  const pref = useStationTradingPref((state) => state.value);
  const setPref = useStationTradingPref((state) => state.setValue);
  const marketHub = useHubFor('market');
  const budgetHydrated = useHydratedStore(useStationTradingPref);
  const hub = COMPARED_HUBS.find((h) => h.id === marketHub.hubId) ?? COMPARED_HUBS[0]!;
  const hubId = hub.id;

  const load = useCallback(async () => {
    const [fills, books, types] = await Promise.all([
      loadHubFills(hub.stationId),
      loadHaulingBooks(hub.stationId),
      loadMarketTypesById(),
    ]);
    return { fills, books, types };
  }, [hub.stationId]);
  const loaded = useWindowedLoad(
    budgetHydrated && marketHub.hydrated ? hubId : null,
    load,
    REREAD_MS
  );

  const fees = useHaulingFees(characterId);
  const { slots: actualSlots } = useOrderSlots(characterId);
  const slotLimit = useHaulingSlotLimit((state) => state.value);
  const setSlotLimit = useHaulingSlotLimit((state) => state.setValue);
  useHydratedStore(useHaulingSlotLimit);
  const slots = plannedSlots(actualSlots, slotLimit, characterId);
  const freeSlots = slots?.free ?? BASE_ORDER_SLOTS;

  const [budgetText, setBudgetText] = useState<string | null>(null);
  const shownBudget = budgetText ?? (pref.budget === null ? '' : String(pref.budget));
  function changeBudget(text: string) {
    setBudgetText(text);
    const amount = Number(text);
    void setPref({ budget: Number.isFinite(amount) && amount > 0 ? amount : null });
  }

  const budget = pref.budget;
  const data = loaded.data;
  const { items, itemBudget, rows } = useMemo(() => {
    const share = stationTradeSlots(freeSlots, budget);
    const ranked =
      data?.fills && data.books
        ? stationTradeRows(data.fills, data.books, data.types, fees.at(hub), share.itemBudget)
        : [];
    return { ...share, rows: ranked };
  }, [data, fees, hub, freeSlots, budget]);
  const [howOpen, setHowOpen] = useState(false);

  const price = (value: number) => <IskAmount value={value} decimals={marketIskDecimals(value)} />;
  const figure = (
    id: string,
    label: string,
    value: (row: StationTradeViewRow) => number,
    render: (row: StationTradeViewRow) => React.ReactNode,
    tooltip?: string
  ): DataTableColumn<StationTradeViewRow> => ({
    id,
    header: label,
    headerTooltip: tooltip,
    headerClassName: 'whitespace-nowrap',
    align: 'right',
    className: 'tabular-nums whitespace-nowrap',
    sortValue: value,
    render,
  });
  const columns: DataTableColumn<StationTradeViewRow>[] = [
    {
      id: 'item',
      header: t('market.stationTrading.columns.item'),
      primary: true,
      stickyStart: true,
      className: isPhone ? 'w-full max-w-36' : 'w-full max-w-0 min-w-40',
      sortValue: (row) => row.name.toLowerCase(),
      render: (row) => (
        <span className="flex min-w-0 items-center gap-2">
          {!isPhone && <TypeIcon typeId={row.typeId} size={32} className="size-6 shrink-0" />}
          <MarketItemLink typeId={row.typeId} hubId={hubId}>
            <span className="line-clamp-2 break-words">{row.name}</span>
          </MarketItemLink>
        </span>
      ),
    },
    figure(
      'buyAt',
      t('market.stationTrading.columns.buyAt'),
      (row) => row.buyAt,
      (row) => (
        <>
          {price(row.buyAt)}
          <span className="block text-[0.6875rem] text-text-dim">
            {t('market.stationTrading.columns.maxBuy')} {price(row.maxBuy)}
          </span>
        </>
      ),
      t('market.stationTrading.columns.buyAtTip')
    ),
    figure(
      'sellAt',
      t('market.stationTrading.columns.sellAt'),
      (row) => row.sellAt,
      (row) => price(row.sellAt),
      t('market.stationTrading.columns.sellAtTip')
    ),
    figure(
      'spread',
      t('market.stationTrading.columns.spread'),
      (row) => row.profitPerUnit,
      (row) => (
        <>
          {price(row.profitPerUnit)}
          <span className="block text-[0.6875rem] text-text-dim">
            {t('filters.percent', { value: Math.round(row.marginPct) })}
          </span>
        </>
      ),
      t('market.stationTrading.columns.spreadTip')
    ),
    figure(
      'bought',
      t(
        isPhone
          ? 'market.stationTrading.columns.boughtShort'
          : 'market.stationTrading.columns.bought'
      ),
      (row) => row.boughtPerDay,
      (row) => `≥${perDay(row.boughtPerDay)}`,
      t('market.stationTrading.columns.boughtTip')
    ),
    figure(
      'sold',
      t(isPhone ? 'market.stationTrading.columns.soldShort' : 'market.stationTrading.columns.sold'),
      (row) => row.soldPerDay,
      (row) => `≥${perDay(row.soldPerDay)}`,
      t('market.stationTrading.columns.soldTip')
    ),
    figure(
      'changes',
      t(
        isPhone
          ? 'market.stationTrading.columns.changesShort'
          : 'market.stationTrading.columns.changes'
      ),
      (row) => row.repricesPerDay,
      (row) => perDay(row.repricesPerDay),
      t('market.stationTrading.columns.changesTip')
    ),
    figure(
      'profit',
      t('market.stationTrading.columns.profit'),
      (row) => row.profitPerDay,
      (row) => (
        <span className="font-semibold text-isk-pos">
          <IskAmount value={row.profitPerDay} decimals={0} />
        </span>
      ),
      t('market.stationTrading.columns.profitTip')
    ),
  ];
  const phoneColumnGroups = [
    {
      id: 'profit',
      label: t('market.stationTrading.groups.profit'),
      columnIds: ['profit', 'spread'],
    },
    {
      id: 'price',
      label: t('market.stationTrading.groups.prices'),
      columnIds: ['buyAt', 'sellAt'],
    },
    {
      id: 'fills',
      label: t('market.stationTrading.groups.fills'),
      columnIds: ['bought', 'sold', 'changes'],
    },
  ];

  const dayText = (day: string) => formatMonthDay(new Date(`${day}T00:00:00Z`), 'UTC');

  let body: React.ReactNode;
  if (loaded.status === 'failed') {
    body = (
      <EmptyState
        title={t('market.stationTrading.errorTitle')}
        action={<Button onClick={loaded.retry}>{t('market.stationTrading.retry')}</Button>}
      />
    );
  } else if (!data) {
    body = <Spinner block="panel" label={t('common.loading')} />;
  } else if (!data.fills || !data.books) {
    body = (
      <EmptyState
        title={t(`market.stationTrading.${data.fills ? 'noPrices' : 'noFills'}Title`, {
          hub: hub.systemName,
        })}
        hint={t('market.stationTrading.noDataHint')}
        action={<Button onClick={loaded.retry}>{t('market.stationTrading.retry')}</Button>}
      />
    );
  } else if (items === 0) {
    body = <EmptyState title={t('market.stationTrading.noSlots')} />;
  } else if (rows.length === 0) {
    body = (
      <EmptyState
        title={t('market.stationTrading.emptyTitle')}
        hint={t('market.stationTrading.emptyHint')}
      />
    );
  } else {
    body = (
      <>
        <div className="flex flex-col gap-1 border-b border-line px-3 py-2 tabular-nums">
          <p className="text-sm">
            {t('market.stationTrading.room', { count: items })}
            {itemBudget !== null && (
              <span className="text-text-dim">
                {' · '}
                {t('market.stationTrading.each', { isk: formatNumber(Math.floor(itemBudget)) })}
              </span>
            )}
          </p>
          <p className="text-[0.6875rem] text-text-dim">
            {t('market.stationTrading.dataLine', {
              from: dayText(data.fills.from),
              to: dayText(data.fills.to),
              hub: hub.systemName,
            })}{' '}
            {t('market.stationTrading.prices')}{' '}
            <DataAgeBadge date={new Date(data.books.asOf)} alwaysVisible />
          </p>
        </div>
        <DataTable
          label={t('market.sections.stationTrading')}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.typeId}
          density="compact"
          responsive="table"
          phoneColumnGroups={phoneColumnGroups}
          virtualize="auto"
          defaultSort={{ columnId: 'profit', direction: 'desc' }}
        />
      </>
    );
  }

  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-3 py-2.5">
        {viewSwitch}
        <HubField
          area="market"
          size="sm"
          label={t('market.tradeHub')}
          shownHubId={hubId}
          hubs={COMPARED_HUBS}
          className="w-32 sm:w-40"
        />
        <label className="flex items-center gap-2 text-xs text-text-dim max-sm:order-1">
          {t('market.stationTrading.budget')}
          <IskInput
            size="sm"
            className="w-40 max-sm:w-28"
            value={shownBudget}
            placeholder={t('market.stationTrading.noLimit')}
            onChange={changeBudget}
            onBlur={() => setBudgetText(null)}
          />
        </label>
        <span className="flex items-center gap-2 text-xs text-text-dim max-sm:order-1">
          {t('market.stationTrading.freeSlots')}
          <span className="text-sm text-text tabular-nums">
            {actualSlots && characterId !== null ? (
              <HaulingSlotCountEdit
                value={freeSlots}
                onCommit={(typed) =>
                  void setSlotLimit(slotLimitAfterEdit(typed, actualSlots.free, characterId))
                }
              />
            ) : (
              freeSlots
            )}
          </span>
        </span>
        <IconButton
          variant="plain"
          size="sm"
          className="ml-auto"
          icon={<Icon.Info size={Icon.ICON_SIZE.sm} aria-hidden="true" />}
          label={t('market.stationTrading.how.open')}
          aria-haspopup="dialog"
          onClick={() => setHowOpen(true)}
        />
      </div>
      {isThinHub(hubId) && (
        <p className="border-b border-line px-3 py-2 text-xs text-warning">
          {t('market.stationTrading.thinHub', { hub: hub.systemName })}
        </p>
      )}
      {body}
      <Modal
        open={howOpen}
        onClose={() => setHowOpen(false)}
        title={t('market.stationTrading.how.title')}
      >
        <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
          {(['prices', 'fills', 'slots', 'limits', 'hubs'] as const).map((key) => (
            <li key={key}>{t(`market.stationTrading.how.${key}`)}</li>
          ))}
        </ul>
      </Modal>
    </Panel>
  );
}
