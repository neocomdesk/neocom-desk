import { redemptionsWorthPer } from '@/engine/loyalty/redemptions';
import { fixed1 } from '@/lib/fixedFormat';
import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  buttonClassName,
  DataTable,
  IskAmount,
  type DataTableColumn,
  Spinner,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { TableActionsMenu } from '@/components/ui/TableExport';
import { useTableExport } from '@/components/ui/useTableExport';
import { formatIsk } from '@/lib/isk';
import { iskPerConcordLp, type ConcordRate } from '@/engine/loyalty/concordExchange';
import { nameForType, type BlueprintCatalog } from '@/features/industry/blueprintCatalog';
import { MarketItemLink } from '@/features/market/MarketItemLink';
import type { ResolvedMaterial } from '@/engine/industry/materialResolution';
import type { PriceBasis } from './priceBasis';
import type { LpBasis } from './lpBasis';
import type { LoyaltyOfferRow } from './offerRows';
import type { LpRate } from '@/engine/loyalty/marketLpValue';
import { useRateEdge } from './useRateEdge';
import {
  formatIskPerLp as formatRate,
  formatSellsPerDay,
  isLowVolume,
  iskPerLpTone,
  resolveLoyaltyRowItem,
  tagWordClassName,
} from './offerRowDisplay';
import { loyaltyOfferMaterialsCsvColumns } from './loyaltyStoreCsv';
import { formatCount } from '@/lib/formatCount';
import type { SkillLevels } from '@/engine/industry/types';
import type { ResolvedStandings } from '@/engine/market/standings';
import type { TradeHub } from '@/market/hubs';
import { SourcingInput } from '@/features/industry/SourcingInput';
import { parseOrKeep } from '@/features/industry/planInputParsers';
import { useRedemptionPricing } from './useRedemptionPricing';
import { TableScroll } from '@/components/ui/TableScroll';

function LoyaltyItemName({ row }: { row: LoyaltyOfferRow }) {
  const { typeId, itemName } = resolveLoyaltyRowItem(row);
  return <span className={entityLinkClassName()}>{typeId === null ? row.itemName : itemName}</span>;
}

export function PhoneUnit({ children }: { children: string }) {
  return (
    <span className="ml-1 text-[0.6875rem] font-normal text-text-dim sm:hidden">{children}</span>
  );
}

export function LoyaltyOfferCost({ row }: { row: LoyaltyOfferRow }) {
  const { lp_cost: lp, isk_cost: isk } = row.offer;
  const parts: ReactNode[] = [];
  if (lp > 0 || (isk === 0 && row.requiredItems.length === 0))
    parts.push(<span key="lp">{formatCount(lp)} LP</span>);
  if (isk > 0 || lp > 0) parts.push(<IskAmount key="isk" value={isk} decimals={0} />);
  for (const item of row.requiredItems)
    parts.push(
      <span key={item.typeId}>
        {formatCount(item.quantity)} {item.name}
      </span>
    );
  return (
    <>
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && ' + '}
          {part}
        </Fragment>
      ))}
    </>
  );
}

export function LoyaltyOfferItemCell({
  row,
  showCost = true,
  lowVolumeTag = true,
  showSells = false,
}: {
  row: LoyaltyOfferRow;
  showCost?: boolean;
  lowVolumeTag?: boolean;
  showSells?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span className="flex flex-col">
      <span>
        <LoyaltyItemName row={row} />
        {row.isBlueprint && (
          <>
            {'\u00a0'}
            <span className={tagWordClassName}>BP</span>{' '}
            <span className="text-xs text-text-dim">
              {t('industry.fitImportRuns', { count: row.offer.quantity })}
            </span>
          </>
        )}
        {lowVolumeTag && isLowVolume(row) && (
          <>
            {' '}
            <span className={tagWordClassName}>{t('loyaltyStore.lowVolumeTag')}</span>
          </>
        )}
      </span>
      {showCost && (
        <span className="text-[0.6875rem] text-text-dim">
          <LoyaltyOfferCost row={row} />
          {showSells && row.sellsPerDay !== null && (
            <> · {t('loyaltyStore.sellsADay', { count: formatSellsPerDay(row.sellsPerDay) })}</>
          )}
        </span>
      )}
    </span>
  );
}

interface OfferDetailProps {
  row: LoyaltyOfferRow;
  catalog: BlueprintCatalog | null;
  hub: TradeHub;
  hubId: string;
  hubName: string;
  skills: SkillLevels;
  standing: ResolvedStandings | undefined;
  priceBasis: PriceBasis;
  lpBasis: LpBasis;
  concord: ConcordRate | null;
  concordPending: boolean;
  playerLp: number | null;
  useOwn: boolean;
  lpBaseline: LpRate | null;
  onPlanInIndustry: (row: LoyaltyOfferRow) => Promise<void>;
}

const EMPTY_MATERIALS: readonly ResolvedMaterial[] = [];

const totalRowClassName =
  'mt-1 flex justify-between gap-4 border-t border-line pt-1 text-sm font-semibold text-text';

export function OfferDetail({
  row,
  catalog,
  hub,
  hubId,
  hubName,
  skills,
  standing,
  priceBasis,
  lpBasis,
  concord,
  concordPending,
  playerLp,
  useOwn,
  lpBaseline,
  onPlanInIndustry,
}: OfferDetailProps) {
  const { t } = useTranslation();
  const { typeId: marketTypeId, itemName: displayName } = resolveLoyaltyRowItem(row);
  const [redemptions, setRedemptions] = useState(1);
  const { result: walked, loading: walking } = useRedemptionPricing({
    row,
    catalog,
    hub,
    redemptions,
    priceBasis,
    skills,
    standing,
    playerLp,
  });
  const profit = walked?.profit ?? row.profit;
  const requiredItemsCost = walked ? walked.requiredItemsCost : row.requiredItemsCost;
  const anyUnfilled = walked?.requiredLines.some((line) => line.unfilled > 0) ?? false;
  const inLpBasis = (iskPerLp: number | null): number | null =>
    lpBasis !== 'concord' ? iskPerLp : concord ? iskPerConcordLp(iskPerLp, concord.rate) : null;
  const shownIskPerLp = inLpBasis(profit.iskPerLp);
  const formatIskPerLp = (value: number | null): string =>
    value === null ? '—' : formatRate(value);
  const runs = walked ? redemptions : 1;
  const currencyItem = row.currency?.item ?? null;
  const worth =
    walked && currencyItem
      ? redemptionsWorthPer(walked, currencyItem.typeId)
      : (row.currency?.worth ?? null);
  const usingYours =
    currencyItem && worth !== null && (currencyItem.owned ?? 0) >= currencyItem.quantity * runs
      ? worth * currencyItem.quantity * runs
      : null;
  const figure = currencyItem ? worth : shownIskPerLp;
  const baseline = currencyItem ? (row.currency?.sellEach ?? null) : (lpBaseline?.rate ?? null);
  const edge = useRateEdge(figure, baseline);
  const figureLabel = currencyItem
    ? t('loyaltyStore.worthPerSpend', { item: currencyItem.name })
    : t(lpBasis === 'concord' ? 'loyaltyStore.iskPerConcordLpSpend' : 'loyaltyStore.iskPerLpSpend');
  const figureText =
    !currencyItem && lpBasis === 'concord' && !concord && !concordPending ? (
      t('loyaltyStore.noConcordExchange')
    ) : figure === null ? (
      '—'
    ) : currencyItem ? (
      <IskAmount value={figure} decimals={1} />
    ) : (
      formatIskPerLp(figure)
    );
  const comparison =
    !edge || figure === null || figure < 0 || baseline === null
      ? edge?.text
      : t(
          currencyItem
            ? 'loyaltyStore.vsSelling'
            : lpBaseline?.source === 'yours'
              ? 'loyaltyStore.vsLpValue'
              : 'loyaltyStore.vsMarketRate',
          {
            percent: edge.text,
            value: currencyItem ? formatIsk(baseline) : formatIskPerLp(baseline),
          }
        );

  const materialColumns = useMemo<DataTableColumn<ResolvedMaterial>[]>(
    () => [
      {
        id: 'name',
        stickyStart: true,
        header: t('loyaltyStore.materialColName'),
        primary: true,
        sortValue: (material) =>
          catalog ? nameForType(catalog, material.typeID) : `#${material.typeID}`,
        render: (material) => (
          <MarketItemLink typeId={material.typeID} hubId={hubId}>
            {catalog ? nameForType(catalog, material.typeID) : `#${material.typeID}`}
          </MarketItemLink>
        ),
      },
      {
        id: 'needed',
        header: t('loyaltyStore.materialColNeeded'),
        align: 'right',
        className: 'tabular-nums text-text-dim',
        sortValue: (material) => material.quantity,
        render: (material) => formatCount(material.quantity),
      },
      {
        id: 'owned',
        header: t('loyaltyStore.materialColOwned'),
        align: 'right',
        className: 'tabular-nums text-text-dim',
        sortValue: (material) => material.ownedQuantity,
        render: (material) => formatCount(material.ownedQuantity),
      },
      {
        id: 'buyCost',
        header: t('loyaltyStore.materialColBuyCost'),
        align: 'right',
        className: 'tabular-nums text-text',
        sortValue: (material) => material.lineCost,
        render: (material) => <IskAmount value={material.lineCost} decimals={0} />,
      },
    ],
    [t, catalog, hubId]
  );
  const materialCsvColumns = useMemo(
    () =>
      loyaltyOfferMaterialsCsvColumns(t, (typeId) =>
        catalog ? nameForType(catalog, typeId) : `#${typeId}`
      ),
    [t, catalog]
  );
  const materialsExport = useTableExport({
    surface: 'lp-offer-materials',
    rows: row.build?.materials ?? EMPTY_MATERIALS,
    columns: materialCsvColumns,
    qualifier: displayName,
  });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h3 className="text-base font-medium text-text">{displayName}</h3>
        {row.isBlueprint && <p className="text-xs text-text-dim">{row.itemName}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {marketTypeId !== null && (
          <MarketItemLink
            typeId={marketTypeId}
            hubId={hubId}
            className={buttonClassName({ variant: 'ghost', size: 'sm' })}
          >
            <span className="inline-flex items-center gap-1.5">
              <Icon.Market size={Icon.ICON_SIZE.sm} aria-hidden="true" />
              {t('loyaltyStore.viewInMarket')}
            </span>
          </MarketItemLink>
        )}
        {row.isBlueprint && row.productTypeId !== null && (
          <Button variant="ghost" size="sm" onClick={() => void onPlanInIndustry(row)}>
            <span className="inline-flex items-center gap-1.5">
              <Icon.Industry size={Icon.ICON_SIZE.sm} aria-hidden="true" />
              {t('loyaltyStore.planInIndustry')}
            </span>
          </Button>
        )}
      </div>

      <label className="flex items-center gap-2 text-xs text-text-dim">
        {t('loyaltyStore.howMany')}
        <SourcingInput
          value={redemptions}
          label={t('loyaltyStore.howMany')}
          inputMode="numeric"
          widthClassName="w-16"
          parse={(raw) => parseOrKeep(redemptions, raw, (n) => Math.max(1, Math.round(n)))}
          onCommit={(next) => {
            if (next !== undefined) setRedemptions(next);
          }}
        />
      </label>
      {walking && (
        <Spinner size="sm" showLabel label={t('loyaltyStore.walkedLoading')} className="text-xs" />
      )}

      <div className="border-y border-line py-3">
        <p className="text-xs text-text-dim">{figureLabel}</p>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span data-testid="offer-rate" className="text-3xl font-semibold tabular-nums text-text">
            {figureText}
          </span>
          {comparison && (
            <span className={`text-sm font-semibold ${edge!.tone}`}>{comparison}</span>
          )}
        </div>
        {walked && !currencyItem && (
          <div className="text-[0.6875rem] tabular-nums text-text-dim">
            {t('loyaltyStore.iskPerLpAtN', {
              atN: formatIskPerLp(shownIskPerLp),
              n: formatCount(redemptions),
              at1: formatIskPerLp(inLpBasis(row.profit.iskPerLp)),
            })}
          </div>
        )}
      </div>

      <dl className="flex flex-col gap-1 text-xs">
        <LedgerLine
          label={t(priceBasis === 'buy' ? 'loyaltyStore.buyPriceAt' : 'loyaltyStore.sellPriceAt', {
            hub: hubName,
          })}
        >
          <span className={walked?.output.moved ? 'text-warning' : undefined}>
            {walked?.output.moved && `${t('loyaltyStore.walkedAverage')} `}
            {profit.revenue === null ? '—' : formatIsk(profit.revenue)}
          </span>
        </LedgerLine>
        {row.revenueCheck?.capped && (
          <div className="text-right text-[0.6875rem] text-warning">
            {t(
              priceBasis === 'buy'
                ? 'loyaltyStore.revenueCappedBuy'
                : 'loyaltyStore.revenueCappedSell',
              {
                price: formatIsk(row.revenueCheck.price),
                listed: formatIsk(row.revenueCheck.listed),
                multiple: fixed1(row.revenueCheck.listed / row.revenueCheck.price),
              }
            )}
          </div>
        )}
        {walked && walked.output.unsold > 0 && (
          <div className="text-right text-[0.6875rem] text-warning">
            {t('loyaltyStore.unsoldUnits', { count: walked.output.unsold })}
          </div>
        )}
        {!!profit.salesTax && (
          <LedgerLine label={t('loyaltyStore.salesTax')} indent>
            {formatIsk(-profit.salesTax)}
          </LedgerLine>
        )}
        {!!profit.brokerFee && (
          <LedgerLine label={t('loyaltyStore.brokerFee')} indent>
            {formatIsk(-profit.brokerFee)}
          </LedgerLine>
        )}
        {(row.offer.lp_cost > 0 || row.offer.isk_cost > 0) && (
          <LedgerLine
            label={`${t('loyaltyStore.storeCost')} · ${formatCount(
              walked ? walked.totals.lpCost : row.offer.lp_cost
            )} LP`}
          >
            {formatIsk(-(walked ? walked.totals.iskCost : row.offer.isk_cost))} ISK
          </LedgerLine>
        )}
        {row.requiredItems.length > 0 && (
          <>
            <LedgerLine label={t('loyaltyStore.requiredItems')}>
              {requiredItemsCost === null ? (
                <span className="text-warning">{t('loyaltyStore.requiredItemsNotPriced')}</span>
              ) : (
                formatIsk(-requiredItemsCost)
              )}
            </LedgerLine>
            <div className="flex flex-col gap-0.5 pl-3">
              {row.requiredItems.map((item, index) => {
                const line = walked?.requiredLines[index];
                const held = line ? line.held : Math.min(item.held ?? 0, item.quantity);
                const toBuy = item.quantity - held;
                const lineCost = line
                  ? line.lineCost
                  : toBuy === 0
                    ? 0
                    : item.unitPrice === null
                      ? null
                      : item.unitPrice * toBuy;
                return (
                  <div
                    key={item.typeId}
                    className="flex justify-between gap-4 text-[0.6875rem] text-text-dim"
                  >
                    <dt>
                      {formatCount(line ? line.unitsNeeded : item.quantity)}{' '}
                      <MarketItemLink typeId={item.typeId} hubId={hubId}>
                        {item.name}
                      </MarketItemLink>
                      {held > 0 && (
                        <span className="ml-2 text-success">
                          {t('loyaltyStore.haveCount', { amount: formatCount(held) })}
                        </span>
                      )}
                    </dt>
                    <dd className="tabular-nums">
                      {line && line.unfilled > 0 ? (
                        <span className="text-warning">
                          {t('loyaltyStore.unfilledUnits', { count: line.unfilled })}
                        </span>
                      ) : lineCost === null ? (
                        <span className="text-warning">
                          {t('loyaltyStore.requiredItemsNotPriced')}
                        </span>
                      ) : (
                        <span className={line?.moved ? 'text-warning' : undefined}>
                          {line?.moved && `${t('loyaltyStore.walkedAverage')} `}
                          {formatIsk(lineCost === 0 ? 0 : -lineCost)}
                        </span>
                      )}
                    </dd>
                  </div>
                );
              })}
            </div>
          </>
        )}
        {row.isBlueprint && row.build && (
          <>
            <LedgerLine label={t(useOwn ? 'loyaltyStore.materialsOwn' : 'loyaltyStore.materials')}>
              {formatIsk(-row.build.materialCost * runs)}
            </LedgerLine>
            <LedgerLine label={t('loyaltyStore.jobFee')}>
              {formatIsk(-row.build.jobFee.total * runs)}
            </LedgerLine>
          </>
        )}
        {(usingYours === null || profit.profit !== null) && (
          <div
            className={
              usingYours === null
                ? totalRowClassName
                : 'mt-1 flex justify-between gap-4 border-t border-line pt-1'
            }
          >
            <dt>
              {currencyItem && currencyItem.unitPrice !== null
                ? t('loyaltyStore.profitIfBought', { item: currencyItem.name })
                : t('loyaltyStore.netProfit')}
            </dt>
            <dd className={`tabular-nums ${iskPerLpTone(profit.profit)}`}>
              {profit.profit === null ? '—' : formatIsk(profit.profit)}
            </dd>
          </div>
        )}
        {usingYours !== null && currencyItem && (
          <>
            {profit.profit !== null && (
              <LedgerLine label={t('loyaltyStore.yourCurrencyBack', { item: currencyItem.name })}>
                +{formatIsk(usingYours - profit.profit)}
              </LedgerLine>
            )}
            <div className={totalRowClassName}>
              <dt>{t('loyaltyStore.profitUsingYours', { item: currencyItem.name })}</dt>
              <dd className={`tabular-nums ${iskPerLpTone(usingYours)}`}>
                {formatIsk(usingYours)}
              </dd>
            </div>
          </>
        )}
      </dl>

      {profit.affordableLp === false && playerLp !== null && (
        <p className="text-xs text-text-dim">
          {t('loyaltyStore.needMoreLp', {
            amount: formatCount(row.offer.lp_cost - playerLp),
          })}
        </p>
      )}
      {row.currency && row.currency.item.unitPrice === null && (
        <p className="text-xs text-text-dim">
          {t('loyaltyStore.currencyNote', { item: row.currency.item.name })}
        </p>
      )}
      {profit.profit === null && !anyUnfilled && !row.currency && (
        <p className="text-xs text-warning">
          {t(
            requiredItemsCost === null
              ? 'loyaltyStore.unpriceableRequiredItem'
              : 'loyaltyStore.unpriceable'
          )}
        </p>
      )}

      {row.isBlueprint && row.build && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className={eyebrowClassName}>{t('loyaltyStore.materials')}</h4>
            <TableActionsMenu name={t('loyaltyStore.materials')} tableExport={materialsExport} />
          </div>
          <TableScroll>
            <DataTable
              {...materialsExport.tableProps}
              label={t('loyaltyStore.materials')}
              columns={materialColumns}
              rows={row.build.materials}
              rowKey={(material) => material.typeID}
              density="compact"
              responsive="table"
            />
          </TableScroll>
        </div>
      )}
    </div>
  );
}

function LedgerLine({
  label,
  indent = false,
  children,
}: {
  label: string;
  indent?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex justify-between gap-4 text-text-dim ${indent ? 'pl-3' : ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums text-text">{children}</dd>
    </div>
  );
}
