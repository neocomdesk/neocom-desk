import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DataAgeBadge, InfoTooltip, LegendToggle, type LegendFilter } from '@/components/ui';
import { NEAR_BEST_BAND, SOLD_PER_DAY_WINDOW_DAYS } from '@/engine/market/daysOfStock';
import { seriesShows, type PriceSeriesChoice } from '@/engine/market/priceHistoryOpen';
import { formatDateWithYear } from '@/lib/formatDateTick';
import {
  compareRegionStroke,
  openPriceStroke,
  PRIMARY_REGION_STROKE,
} from './compareRegionStrokes';
import { destroyedAsOfDate, type DestroyedSeries } from './destroyedPerDay';
import { chartOpenSideLabel } from './priceHistoryLabels';
import {
  BAND_FILL_OPACITY,
  openKey,
  regionKey,
  SIDES,
  STOCK_KEY,
  STOCK_STROKE,
  type OpenLine,
} from './priceHistoryLines';
import type { ComparedRegionSeries, DaysOfStockLine } from './PriceHistoryChart';

interface LegendItemProps {
  label: string;
  shape: 'swatch' | 'line' | 'dashed';
  color: string;
  opacity?: number;
  dash?: string;
  width?: number;
  note?: ReactNode;
  filterKey?: string;
  filter?: LegendFilter;
}

function LegendItem({
  label,
  shape,
  color,
  opacity = 1,
  dash,
  width = 2,
  note,
  filterKey,
  filter,
}: LegendItemProps) {
  const toggles = filter !== undefined && filterKey !== undefined;
  const shown = !toggles || !filter.hidden.has(filterKey);
  const glyph = (
    <>
      <svg width="14" height="8" aria-hidden="true" className="shrink-0">
        {shape === 'swatch' ? (
          <rect
            x="0.5"
            y="0.5"
            width="13"
            height="7"
            fill={color}
            fillOpacity={shown ? opacity : 0}
            stroke={color}
          />
        ) : (
          <line
            x1="0"
            y1="4"
            x2="14"
            y2="4"
            stroke={color}
            strokeWidth={width}
            strokeDasharray={dash ?? (shape === 'dashed' ? '4 3' : undefined)}
          />
        )}
      </svg>
      {label}
    </>
  );
  return (
    <span className="flex items-center gap-1.5">
      {toggles ? (
        <LegendToggle filterKey={filterKey} filter={filter}>
          {glyph}
        </LegendToggle>
      ) : (
        glyph
      )}
      {note}
    </span>
  );
}

function OpenLegend({
  line,
  series,
  filter,
}: {
  line: OpenLine;
  series: PriceSeriesChoice;
  filter: LegendFilter;
}) {
  const { t } = useTranslation();
  return (
    <>
      {SIDES.filter((side) => seriesShows(series, side)).map((side) => (
        <li key={side}>
          <LegendItem
            label={chartOpenSideLabel(t, side, line.label)}
            shape="line"
            color={openPriceStroke(line.region, side).color}
            dash={openPriceStroke(line.region, side).dash}
            width={openPriceStroke(line.region, side).width}
            filterKey={openKey(line.regionId, side)}
            filter={filter}
          />
        </li>
      ))}
    </>
  );
}

interface PriceHistoryLegendProps {
  filter: LegendFilter;
  tradedRangeLabel: string;
  openLines: readonly OpenLine[];
  series: PriceSeriesChoice;
  primaryOpen: boolean;
  primaryAverageLabel: string;
  primaryAverageNote: ReactNode;
  showsMovingAverage: boolean;
  destroyed: DestroyedSeries | null;
  daysOfStock: DaysOfStockLine | null;
  stockFilter: LegendFilter | null;
  stockLabel: string;
  comparisons: readonly ComparedRegionSeries[];
  comparedAverageLabel: (c: ComparedRegionSeries) => string;
  noOrderDataTip: (regionId: number | undefined, label: string) => ReactNode;
}

export function PriceHistoryLegend({
  filter,
  tradedRangeLabel,
  openLines,
  series,
  primaryOpen,
  primaryAverageLabel,
  primaryAverageNote,
  showsMovingAverage,
  destroyed,
  daysOfStock,
  stockFilter,
  stockLabel,
  comparisons,
  comparedAverageLabel,
  noOrderDataTip,
}: PriceHistoryLegendProps) {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 px-3 pt-2 pb-1 text-[0.6875rem] text-text-dim">
      <li>
        <LegendItem
          label={tradedRangeLabel}
          shape="swatch"
          color="var(--color-accent-dim)"
          opacity={BAND_FILL_OPACITY}
          filterKey="range"
          filter={filter}
          note={
            <InfoTooltip
              label={t('common.aboutLabel', { label: tradedRangeLabel })}
              content={
                openLines.length > 0
                  ? t('market.priceHistory.tradedRangeAtCloseTip')
                  : t('market.priceHistory.tradedRangeTip')
              }
            />
          }
        />
      </li>
      {primaryOpen ? (
        <OpenLegend line={openLines.find((l) => l.primary)!} series={series} filter={filter} />
      ) : (
        <li>
          <LegendItem
            label={primaryAverageLabel}
            shape="line"
            color={PRIMARY_REGION_STROKE.color}
            filterKey="average"
            filter={filter}
            note={primaryAverageNote}
          />
        </li>
      )}
      {showsMovingAverage && (
        <li>
          <LegendItem
            label={t('market.priceHistory.movingAverage')}
            shape="dashed"
            color="var(--color-text-dim)"
            filterKey="movingAverage"
            filter={filter}
          />
        </li>
      )}
      <li>
        <LegendItem
          label={t('market.priceHistory.volume')}
          shape="swatch"
          color="var(--color-line-bright)"
          filterKey="volume"
          filter={filter}
        />
      </li>
      <li>
        <LegendItem
          label={t('market.priceHistory.orderCount')}
          shape="line"
          color="var(--color-series-order-count)"
          filterKey="orderCount"
          filter={filter}
        />
      </li>
      {destroyed && (
        <li>
          <LegendItem
            label={t('market.priceHistory.destroyed')}
            shape="dashed"
            dash="1 3"
            color="var(--color-text)"
            filterKey="destroyed"
            filter={filter}
            note={
              <>
                <InfoTooltip
                  label={t('common.aboutLabel', { label: t('market.priceHistory.destroyed') })}
                  content={t('market.priceHistory.destroyedTip')}
                />
                <DataAgeBadge date={destroyedAsOfDate(destroyed)} />
              </>
            }
          />
        </li>
      )}
      {daysOfStock && stockFilter && (
        <li>
          <LegendItem
            label={stockLabel}
            shape="line"
            color={STOCK_STROKE.color}
            dash={STOCK_STROKE.dash}
            width={STOCK_STROKE.width}
            filterKey={STOCK_KEY}
            filter={stockFilter}
            note={
              daysOfStock.shown &&
              !daysOfStock.loading &&
              (daysOfStock.series ? (
                <>
                  <span>
                    {t('market.priceHistory.daysOfStockFrom', {
                      date: formatDateWithYear(daysOfStock.series.from),
                    })}
                  </span>
                  <InfoTooltip
                    label={t('common.aboutLabel', { label: stockLabel })}
                    content={t('market.priceHistory.daysOfStockTip', {
                      station: daysOfStock.station,
                      region: daysOfStock.region,
                      percent: Math.round(NEAR_BEST_BAND * 100),
                      window: SOLD_PER_DAY_WINDOW_DAYS,
                    })}
                  />
                </>
              ) : (
                <span>{t('market.priceHistory.daysOfStockNone')}</span>
              ))
            }
          />
        </li>
      )}
      {comparisons.map((c, slot) => {
        const stroke = compareRegionStroke(slot);
        const open = openLines.find((l) => l.regionId === c.regionId);
        if (open)
          return <OpenLegend key={c.regionId} line={open} series={series} filter={filter} />;
        const label =
          c.status === 'loading'
            ? t('market.priceHistory.compareLoading', { region: c.name })
            : c.status === 'error'
              ? t('market.priceHistory.compareFailed', { region: c.name })
              : c.points.length === 0
                ? t('market.priceHistory.compareEmpty', { region: c.name })
                : comparedAverageLabel(c);
        const drawn = c.status === 'ready' && c.points.length > 0;
        return (
          <li key={c.regionId}>
            <LegendItem
              label={label}
              shape="line"
              color={stroke.color}
              dash={stroke.dash}
              filterKey={drawn ? regionKey(c.regionId) : undefined}
              filter={filter}
              note={drawn ? noOrderDataTip(c.regionId, label) : undefined}
            />
          </li>
        );
      })}
    </ul>
  );
}
