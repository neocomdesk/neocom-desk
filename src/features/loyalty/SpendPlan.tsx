import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataTable,
  EmptyState,
  FilterChip,
  IconButton,
  IskAmount,
  LoadFailedState,
  Panel,
  type DataTableColumn,
  Spinner,
  StatChip,
  StatChips,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  FALLBACK_FLOOR_SHARE,
  LIST_PREMIUM,
  type SellRoute,
  type SpendFloor,
  type SpendPlanRow,
  type SpendStop,
} from '@/engine/loyalty/spendPlan';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import type { AsyncLoad } from '@/lib/useAsyncLoad';
import type { LoyaltyOfferRow } from './offerRows';
import { formatIskPerLp } from './offerRowDisplay';
import {
  LISTING_DAYS,
  type CurrencyPlanView,
  type LpPlanView,
  type SpendPlanView,
} from './useSpendPlan';
import { stockLocationLabel } from '@/features/industry/ownedStockDetection';
import type { Translate } from '@/lib/translate';

const ROUTE_KEYS = {
  now: 'loyaltyStore.spendPlan.routeNow',
  list: 'loyaltyStore.spendPlan.routeList',
  build: 'loyaltyStore.spendPlan.routeBuild',
} as const;

function lineAction(line: { route: SellRoute }, row: LoyaltyOfferRow) {
  return ROUTE_KEYS[row.isBlueprint ? 'build' : line.route];
}

function lineName(row: LoyaltyOfferRow): string {
  return row.isBlueprint ? (row.productName ?? row.itemName) : row.itemName;
}

const noteClassName = 'text-[0.6875rem] text-text-dim';

export function SpendLpButton({
  playerLp,
  lpAccess = null,
  rankable,
  loading,
  open,
  currency = null,
  onClick,
}: {
  playerLp: number | null;
  lpAccess?: 'signedOut' | 'noScope' | null;
  rankable: boolean;
  loading: boolean;
  open: boolean;
  currency?: { held: number } | null;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const lpReason =
    playerLp === null
      ? lpAccess === 'signedOut'
        ? t('loyaltyStore.spendPlan.lpSignedOut')
        : lpAccess === 'noScope'
          ? t('loyaltyStore.spendPlan.lpNoScope')
          : t('loyaltyStore.spendPlan.lpUnknown')
      : playerLp <= 0
        ? t('loyaltyStore.spendPlan.lpNone')
        : null;
  const holdingReason = currency?.held === 0 ? t('loyaltyStore.spendPlan.currencyNone') : null;
  const reason =
    (currency ? holdingReason : lpReason) ??
    (rankable ? null : t('loyaltyStore.spendPlan.noRankedOffers'));
  const label = currency
    ? t('loyaltyStore.spendPlan.actionCurrency')
    : playerLp !== null && reason === null
      ? t('loyaltyStore.spendPlan.actionWithLp', { lp: formatCount(playerLp) })
      : t('loyaltyStore.spendPlan.action');
  return (
    <FilterChip
      label={label}
      selected={open}
      expanded={open}
      disabled={!open && (reason !== null || loading)}
      tooltip={
        reason ??
        t(
          currency
            ? 'loyaltyStore.spendPlan.actionCurrencyHint'
            : 'loyaltyStore.spendPlan.actionHint'
        )
      }
      onToggle={onClick}
    />
  );
}

type PlanRow = SpendPlanRow & { row: LoyaltyOfferRow };

const FLOOR_KEYS = {
  yours: 'loyaltyStore.spendPlan.stopFloorYours',
  market: 'loyaltyStore.spendPlan.stopFloorMarket',
  best: 'loyaltyStore.spendPlan.stopFloorBest',
} as const satisfies Record<SpendFloor['source'], string>;

function turnInsToBuy(r: PlanRow): string[] {
  return r.turnIns
    .filter((line) => line.bought > 0)
    .map((line) => {
      const name = r.row.requiredItems.find((item) => item.typeId === line.typeId)?.name;
      return `${formatCount(line.bought)}× ${name ?? `#${line.typeId}`}`;
    });
}

function ownedNote(r: PlanRow, view: LpPlanView, t: Translate): string | null {
  const owned = r.turnIns.reduce((sum, line) => sum + line.owned, 0);
  if (owned <= 0) return null;
  const unitsByLabel = new Map<string, number>();
  for (const line of r.turnIns) {
    if (line.owned <= 0) continue;
    for (const placement of view.ownedPlacements.get(line.typeId) ?? []) {
      const label = stockLocationLabel(placement, view.locationNames, t);
      unitsByLabel.set(label, (unitsByLabel.get(label) ?? 0) + placement.quantity);
    }
  }
  const labels = [...unitsByLabel].sort((a, b) => b[1] - a[1]).map(([label]) => label);
  if (labels.length === 0) return t('loyaltyStore.spendPlan.ownedUsed', { count: owned });
  return labels.length === 1
    ? t('loyaltyStore.spendPlan.ownedAt', { count: owned, place: labels[0] })
    : t('loyaltyStore.spendPlan.ownedAtMore', {
        count: owned,
        place: labels[0],
        more: labels.length - 1,
      });
}

function StopLine({ stop, view }: { stop: SpendStop; view: LpPlanView }) {
  const { t } = useTranslation();
  const stopped = stop.offerId === null ? undefined : view.rowsById.get(stop.offerId);
  const name = stopped ? lineName(stopped) : null;
  const rate = stop.iskPerLp === null ? '' : formatIskPerLp(stop.iskPerLp);
  let text: string;
  switch (stop.reason) {
    case 'lpExhausted':
      text = t('loyaltyStore.spendPlan.stopLp', { lp: formatCount(view.result.lpLeft), name });
      break;
    case 'marketFull':
      text = t('loyaltyStore.spendPlan.stopMarketFull', { days: LISTING_DAYS });
      break;
    case 'nothingProfitable':
      text =
        view.candidates === 0
          ? t('loyaltyStore.spendPlan.noRankedOffers')
          : name === null
            ? t('loyaltyStore.spendPlan.stopUnpriced')
            : t('loyaltyStore.spendPlan.stopLoss', { name });
      break;
    case 'wallet':
      text = t('loyaltyStore.spendPlan.stopWallet', {
        name,
        wallet: formatIskCompact(view.walletBalance ?? 0),
      });
      break;
    case 'belowFloor': {
      const floor = stop.floor!;
      text = t(FLOOR_KEYS[floor.source], {
        name,
        rate,
        floor: formatIskPerLp(floor.rate),
        best: floor.source === 'best' ? formatIskPerLp(floor.best) : '',
        share: Math.round(FALLBACK_FLOOR_SHARE * 100),
      });
      break;
    }
  }
  return <p className={noteClassName}>{text}</p>;
}

function PlanBody({
  view,
  playerLp,
  onSelectOffer,
}: {
  view: LpPlanView;
  playerLp: number | null;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
}) {
  const { t } = useTranslation();
  const { result } = view;
  const planRows = useMemo<PlanRow[]>(
    () =>
      result.rows.flatMap((r) => {
        const row = view.rowsById.get(r.offerId);
        return row ? [{ ...r, row }] : [];
      }),
    [result.rows, view.rowsById]
  );
  const columns = useMemo<DataTableColumn<PlanRow>[]>(
    () => [
      {
        id: 'offer',
        header: t('loyaltyStore.spendPlan.colOffer'),
        primary: true,
        render: (r) => (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{lineName(r.row)}</span>
            <span className={noteClassName}>{t(lineAction(r, r.row))}</span>
          </span>
        ),
      },
      {
        id: 'times',
        header: t('loyaltyStore.spendPlan.colTimes'),
        align: 'right',
        render: (r) => t('loyaltyStore.spendPlan.times', { count: r.redemptions }),
      },
      {
        id: 'lp',
        header: t('loyaltyStore.spendPlan.colLp'),
        align: 'right',
        stackAffix: { after: t('loyaltyStore.spendPlan.affixLp') },
        render: (r) => formatCount(r.lpSpent),
      },
      {
        id: 'iskCost',
        header: t('loyaltyStore.spendPlan.colIskCost'),
        align: 'right',
        stackAffix: { after: t('loyaltyStore.spendPlan.affixIsk') },
        render: (r) => <IskAmount value={r.iskCost} decimals={0} />,
      },
      {
        id: 'turnIns',
        header: t('loyaltyStore.spendPlan.colTurnIns'),
        align: 'right',
        stackEdge: 'below',
        cellClassName: (r) => (r.turnIns.length === 0 ? '[.dt-stacked_&]:hidden!' : undefined),
        render: (r) => {
          if (r.turnIns.length === 0) return '—';
          const ownedLabel = ownedNote(r, view, t);
          const toBuy = turnInsToBuy(r);
          return (
            <span className="inline-flex flex-col items-end [.dt-stacked_&]:items-start">
              <span>
                <span className={`hidden [.dt-stacked_&]:inline ${noteClassName}`}>
                  {t('loyaltyStore.spendPlan.colTurnIns')}{' '}
                </span>
                <IskAmount value={r.turnInsCost} decimals={0} />
              </span>
              {toBuy.length > 0 && <span className={noteClassName}>{toBuy.join(', ')}</span>}
              {ownedLabel !== null && <span className={noteClassName}>{ownedLabel}</span>}
            </span>
          );
        },
      },
      {
        id: 'income',
        header: t('loyaltyStore.spendPlan.colIncome'),
        align: 'right',
        cardCorner: true,
        render: (r) => <IskAmount value={r.income} decimals={0} className="text-isk-pos" />,
      },
    ],
    [t, view]
  );

  if (result.rows.length === 0) {
    return (
      <EmptyState
        title={
          result.stop.reason === 'nothingProfitable' && view.candidates > 0
            ? t('loyaltyStore.spendPlan.empty')
            : t('loyaltyStore.spendPlan.emptyStopped')
        }
        hint={<StopLine stop={result.stop} view={view} />}
      />
    );
  }

  return (
    <div className="flex flex-col">
      <div className="px-3 py-1">
        <StatChips>
          <StatChip
            label={t('loyaltyStore.spendPlan.statProfit')}
            emphasis
            tone="success"
            value={
              <>
                <IskAmount value={result.totals.profit} decimals={0} />
                {result.iskPerLp !== null &&
                  ` ${t('loyaltyStore.spendPlan.statRate', { rate: formatIskPerLp(result.iskPerLp) })}`}
              </>
            }
          />
          <StatChip
            label={t('loyaltyStore.spendPlan.colIncome')}
            value={<IskAmount value={result.totals.income} decimals={0} />}
          />
          <StatChip
            label={t('loyaltyStore.spendPlan.statPurchases')}
            value={<IskAmount value={result.totals.purchases} decimals={0} />}
          />
          <StatChip
            label={t('loyaltyStore.spendPlan.colLp')}
            value={t('loyaltyStore.spendPlan.statLpValue', {
              spent: formatCount(result.totals.lpSpent),
              balance: formatCount(playerLp ?? 0),
            })}
          />
        </StatChips>
      </div>
      <DataTable
        label={t('loyaltyStore.spendPlan.title')}
        columns={columns}
        rows={planRows}
        rowKey={(r) => `${r.offerId}:${r.route}`}
        onRowClick={(r) => onSelectOffer(r.row)}
        density="compact"
        stackLayout="dense"
      />
      <div className="flex flex-col gap-0.5 border-t border-line px-3 py-1.5">
        <StopLine stop={result.stop} view={view} />
        <p className={noteClassName}>
          {t('loyaltyStore.spendPlan.lpLeft', { lp: formatCount(result.lpLeft) })}
        </p>
        {view.walletBalance === null && (
          <p className={noteClassName}>{t('loyaltyStore.spendPlan.walletUnknown')}</p>
        )}
        {result.unpriced.length > 0 && (
          <p className={noteClassName}>
            {t('loyaltyStore.spendPlan.unpriced', { count: result.unpriced.length })}
          </p>
        )}
      </div>
    </div>
  );
}

function CurrencyPlanBody({
  view,
  onSelectOffer,
}: {
  view: CurrencyPlanView;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
}) {
  const { t } = useTranslation();
  if (view.currencies.length === 0)
    return <EmptyState title={t('loyaltyStore.spendPlan.currencyNone')} />;
  return (
    <div className="flex flex-col divide-y divide-line">
      {view.currencies.map(({ typeId, name, held, sale, left: rest, result }) => {
        const left = result.lpLeft;
        const total = result.totals.profit + rest.value;
        return (
          <div key={typeId} className="flex flex-wrap items-center gap-x-10 gap-y-3 px-3 py-2">
            <h3 className="w-full text-xs text-text">
              {t('loyaltyStore.spendPlan.spending', { amount: formatCount(held), item: name })}
            </h3>
            <div className="tabular-nums">
              <div className="text-3xl font-semibold text-isk-pos">
                <IskAmount value={total} decimals={1} />
                <span className="ml-2 text-xs font-normal text-text-dim">
                  {t('loyaltyStore.spendPlan.totalIsk')}
                </span>
              </div>
              {sale.units > 0 && (
                <p className={noteClassName}>
                  {t('loyaltyStore.spendPlan.currencyVsSell', {
                    value: formatIskCompact(sale.value),
                    amount: formatCount(sale.units),
                    item: name,
                  })}
                </p>
              )}
              {result.totals.purchases > 0 && (
                <p className={noteClassName}>
                  {t('loyaltyStore.spendPlan.upFront', {
                    value: formatIskCompact(result.totals.purchases),
                  })}
                </p>
              )}
            </div>
            <ol className="w-full max-w-md text-xs">
              {result.rows.map((line) => {
                const row = view.rowsById.get(line.offerId)!;
                return (
                  <li
                    key={`${line.offerId}:${line.route}`}
                    className="flex justify-between gap-4 py-0.5"
                  >
                    <button
                      type="button"
                      className="text-left text-accent hover:underline"
                      onClick={() => onSelectOffer(row)}
                    >
                      {t(lineAction(line, row))}: {formatCount(line.redemptions)} × {lineName(row)}
                    </button>
                    <span className="tabular-nums text-text-dim">{formatCount(line.lpSpent)}</span>
                  </li>
                );
              })}
              {left > 0 &&
                (rest.listed > 0 && rest.listed < left
                  ? ([
                      ['list', rest.listed],
                      ['now', left - rest.listed],
                    ] as const)
                  : ([[rest.listed > 0 ? 'list' : 'now', left]] as const)
                ).map(([route, units]) => (
                  <li key={route} className="flex justify-between gap-4 py-0.5">
                    <span className="text-text">
                      {t(ROUTE_KEYS[route])}: {t('loyaltyStore.spendPlan.sellRest')}
                    </span>
                    <span className="tabular-nums text-text-dim">{formatCount(units)}</span>
                  </li>
                ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}

export function SpendPlanPanel({
  plan,
  playerLp,
  onSelectOffer,
  onClose,
  currency = false,
}: {
  currency?: boolean;
  plan: AsyncLoad<SpendPlanView>;
  playerLp: number | null;
  onSelectOffer: (row: LoyaltyOfferRow) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Panel
      title={t(currency ? 'loyaltyStore.spendPlan.actionCurrency' : 'loyaltyStore.spendPlan.title')}
      meta={currency ? undefined : t('loyaltyStore.spendPlan.meta')}
      wrapMeta
      padded={false}
      actions={
        <IconButton
          icon={<Icon.Close />}
          label={t('loyaltyStore.spendPlan.close')}
          size="sm"
          onClick={onClose}
        />
      }
    >
      <p className={`border-b border-line px-3 py-1.5 ${noteClassName}`}>
        {t('loyaltyStore.spendPlan.planNote', {
          percent: Math.round(LIST_PREMIUM * 100),
          days: LISTING_DAYS,
        })}
      </p>
      {plan.status === 'ready' ? (
        'currencies' in plan.data ? (
          <CurrencyPlanBody view={plan.data} onSelectOffer={onSelectOffer} />
        ) : (
          <PlanBody view={plan.data} playerLp={playerLp} onSelectOffer={onSelectOffer} />
        )
      ) : plan.status === 'failed' ? (
        <LoadFailedState onRetry={plan.retry} />
      ) : (
        <Spinner
          size="sm"
          showLabel
          label={t('loyaltyStore.walkedLoading')}
          className="px-3 py-2 text-[0.6875rem]"
        />
      )}
    </Panel>
  );
}
