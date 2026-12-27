import { useIsPhone } from '@/lib/useIsPhone';
import { useCallback, useMemo } from 'react';
import { RateFigure } from './RateFigure';
import { useTranslation } from 'react-i18next';
import { IskAmount, type DataTableColumn } from '@/components/ui';
import { COL_ISK } from '@/components/ui/dataTableWidths';
import { iskPerConcordLp, type ConcordRate } from '@/engine/loyalty/concordExchange';
import {
  LOYALTY_STORE_OFFERS_COLUMN_IDS,
  type LoyaltyStoreOffersColumnId,
} from '@/features/loyalty/loyaltyStoreColumns';
import type { LpBasis } from '@/features/loyalty/lpBasis';
import { LoyaltyOfferCost, LoyaltyOfferItemCell, PhoneUnit } from '@/features/loyalty/OfferDetail';
import {
  formatIskPerLp,
  costSortValue,
  formatSellsPerDay,
  isLowVolume,
  missingCount,
  stillNeeded,
  iskPerLpTone,
} from '@/features/loyalty/offerRowDisplay';
import type { LoyaltyOfferRow } from '@/features/loyalty/offerRows';
import { WithLpCell } from '@/features/loyalty/WithLpCell';
import { WITH_LP_ROWS } from '@/features/loyalty/withLp';
import type { WithLpState } from '@/features/loyalty/useWithLp';

export const CURRENCY_COLUMN_ID = 'perCurrency';

const NO_WITH_LP: ReadonlyMap<number, WithLpState> = new Map();

function withLpProfit(value: WithLpState | undefined): number | null {
  return typeof value === 'object' ? value.profit : null;
}

export function useLoyaltyOfferColumns({
  lpBasis,
  concord,
  concordPending,
  isColumnVisible,
  playerLp = null,
  withLp = NO_WITH_LP,
  sortColumnId,
  currencyStore = false,
  lpOffers = true,
  lpBaseline = null,
}: {
  lpBasis: LpBasis;
  concord: ConcordRate | null;
  concordPending: boolean;
  isColumnVisible: (id: LoyaltyStoreOffersColumnId) => boolean;
  playerLp?: number | null;
  withLp?: ReadonlyMap<number, WithLpState>;
  sortColumnId?: string;
  currencyStore?: boolean;
  lpOffers?: boolean;
  lpBaseline?: number | null;
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const shownIskPerLp = useCallback(
    (row: LoyaltyOfferRow): number | null =>
      lpBasis === 'concord'
        ? concord
          ? iskPerConcordLp(row.profit.iskPerLp, concord.rate)
          : null
        : row.profit.iskPerLp,
    [lpBasis, concord]
  );
  const cornerId: LoyaltyStoreOffersColumnId =
    LOYALTY_STORE_OFFERS_COLUMN_IDS.find((id) => id === sortColumnId && isColumnVisible(id)) ??
    'iskPerLp';
  const optionalColumns = useMemo<
    Record<LoyaltyStoreOffersColumnId, DataTableColumn<LoyaltyOfferRow>>
  >(
    () => ({
      sellsPerDay: {
        id: 'sellsPerDay',
        header: t('loyaltyStore.colSellsPerDay'),
        align: 'right',
        width: '12ch',
        headerClassName: 'whitespace-nowrap',
        stackAffix: { after: t('loyaltyStore.perDayAffix') },
        cardCorner: cornerId === 'sellsPerDay',
        sortValue: (row) => row.sellsPerDay ?? undefined,
        cellClassName: (row) =>
          `tabular-nums${isPhone && cornerId !== 'sellsPerDay' && isLowVolume(row) ? ' text-warning!' : ''}`,
        render: (row) => {
          if (row.sellsPerDay === null) return '—';
          if (row.sellsPerDay === 0) return t('loyaltyStore.sellsNone');
          return (
            <>
              {isPhone && cornerId !== 'sellsPerDay' && isLowVolume(row) && (
                <span className="sr-only">{t('loyaltyStore.lowVolumeTag')}: </span>
              )}
              {formatSellsPerDay(row.sellsPerDay)}
              {cornerId === 'sellsPerDay' && <PhoneUnit>{t('loyaltyStore.perDayAffix')}</PhoneUnit>}
            </>
          );
        },
      },
      profit: {
        id: 'profit',
        header: t(currencyStore ? 'loyaltyStore.colProfitIfBought' : 'loyaltyStore.colProfit'),
        align: 'right',
        width: COL_ISK,
        stackAffix: {
          after: t(currencyStore ? 'loyaltyStore.profitIfBoughtAffix' : 'loyaltyStore.profitAffix'),
        },
        sortValue: (row) => row.profit.profit ?? undefined,
        cellClassName: (row) => iskPerLpTone(row.profit.profit),
        cardCorner: cornerId === 'profit',
        render: (row) =>
          row.profit.profit === null ? (
            '—'
          ) : (
            <>
              <IskAmount value={row.profit.profit} decimals={0} />
              {cornerId === 'profit' && (
                <PhoneUnit>
                  {t(
                    currencyStore ? 'loyaltyStore.profitIfBoughtAffix' : 'loyaltyStore.profitAffix'
                  ).trim()}
                </PhoneUnit>
              )}
            </>
          ),
      },
      withLp: {
        id: 'withLp',
        header: t('loyaltyStore.colWithLp'),
        headerTooltip: t('loyaltyStore.colWithLpHint', { count: WITH_LP_ROWS }),
        align: 'right',
        width: '16ch',
        headerClassName: 'whitespace-nowrap',
        cardCorner: cornerId === 'withLp',
        sortValue: (row) => withLpProfit(withLp.get(row.offer.offer_id)) ?? undefined,
        cellClassName: (row) =>
          `tabular-nums ${iskPerLpTone(withLpProfit(withLp.get(row.offer.offer_id)))}`,
        render: (row) => <WithLpCell value={withLp.get(row.offer.offer_id)} />,
      },
      stillNeeded: {
        id: 'stillNeeded',
        header: t('loyaltyStore.colStillNeeded'),
        width: '18ch',
        sortValue: (row) => missingCount(row, playerLp),
        cellClassName: () => 'tabular-nums',
        render: (row) => stillNeeded(row, playerLp) ?? '—',
      },
      iskPerLp: {
        id: 'iskPerLp',
        header: t(
          lpBasis === 'concord' ? 'loyaltyStore.colIskPerConcordLp' : 'loyaltyStore.colIskPerLp'
        ),
        align: 'right',
        width: '14ch',
        headerClassName: 'whitespace-nowrap',
        stackAffix: { after: ` ${t('loyaltyStore.iskPerLpUnit')}` },
        cardCorner: cornerId === 'iskPerLp',
        sortValue: (row) => shownIskPerLp(row) ?? undefined,
        cellClassName: () => 'tabular-nums',
        render: (row) => {
          if (lpBasis === 'concord' && concordPending) return '—';
          if (lpBasis === 'concord' && !concord) {
            return (
              <>
                <span className="max-sm:hidden">{t('loyaltyStore.noConcordExchange')}</span>
                <span className="sm:hidden">—</span>
              </>
            );
          }
          const value = shownIskPerLp(row);
          if (value === null) return '—';
          return (
            <RateFigure
              figure={value}
              baseline={lpBaseline}
              unit={cornerId === 'iskPerLp' ? t('loyaltyStore.iskPerLpUnit') : null}
            >
              {formatIskPerLp(value)}
            </RateFigure>
          );
        },
      },
    }),
    [
      t,
      lpBasis,
      concord,
      concordPending,
      shownIskPerLp,
      cornerId,
      isPhone,
      playerLp,
      withLp,
      lpBaseline,
      currencyStore,
    ]
  );
  const phoneWarnsInSells = isPhone && isColumnVisible('sellsPerDay') && cornerId !== 'sellsPerDay';
  const itemColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: 'item',
      header: t('loyaltyStore.colItem'),
      primary: true,
      minWidth: '14rem',
      sortValue: (row) => row.itemName,
      render: (row) => (
        <LoyaltyOfferItemCell
          row={row}
          showCost={!isPhone}
          showSells={currencyStore && !isColumnVisible('sellsPerDay')}
          lowVolumeTag={!phoneWarnsInSells}
        />
      ),
    }),
    [t, phoneWarnsInSells, isPhone, currencyStore, isColumnVisible]
  );
  const costColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: 'cost',
      header: t('loyaltyStore.colCost'),
      width: '14ch',
      sortValue: costSortValue,
      render: (row) => <LoyaltyOfferCost row={row} />,
    }),
    [t]
  );
  const currencyColumn = useMemo<DataTableColumn<LoyaltyOfferRow>>(
    () => ({
      id: CURRENCY_COLUMN_ID,
      header: t('loyaltyStore.colWorth'),
      headerTooltip: t('loyaltyStore.colWorthHint'),
      align: 'right',
      width: '12ch',
      cardCorner: !lpOffers,
      sortValue: (row) => row.currency?.worth ?? undefined,
      cellClassName: () => 'tabular-nums',
      render: (row) =>
        row.currency === null || row.currency.worth === null ? (
          '—'
        ) : (
          <RateFigure
            figure={row.currency.worth}
            baseline={row.currency.sellEach ?? null}
            unit={lpOffers ? null : t('loyaltyStore.perItemUnit')}
          >
            <IskAmount value={row.currency.worth} decimals={1} />
          </RateFigure>
        ),
    }),
    [t, lpOffers]
  );
  const columns = useMemo<DataTableColumn<LoyaltyOfferRow>[]>(
    () => [
      itemColumn,
      ...(isPhone ? [costColumn] : []),
      ...LOYALTY_STORE_OFFERS_COLUMN_IDS.filter(
        (id) =>
          isColumnVisible(id) &&
          (lpOffers || id !== 'iskPerLp') &&
          (id !== 'withLp' || (playerLp !== null && playerLp > 0))
      ).map((id) => optionalColumns[id]),
      ...(currencyStore ? [currencyColumn] : []),
    ],
    [
      itemColumn,
      costColumn,
      isPhone,
      optionalColumns,
      isColumnVisible,
      lpOffers,
      currencyStore,
      currencyColumn,
      playerLp,
    ]
  );
  return { columns, optionalColumns };
}
