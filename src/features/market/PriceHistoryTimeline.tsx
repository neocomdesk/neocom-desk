import { Brush, ComposedChart, Line, ResponsiveContainer } from 'recharts';
import { useTranslation } from 'react-i18next';
import { formatDateWithYear } from '@/lib/formatDateTick';
import { COARSE_POINTER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import type { DateWindow } from '@/engine/market/priceHistoryWindow';
import { PRIMARY_REGION_STROKE } from './compareRegionStrokes';

const HEIGHT = 44;
const TRAVELLER_WIDTH = 8;
const TOUCH_TRAVELLER_WIDTH = 24;

export interface PriceHistoryTimelineProps {
  rows: readonly { date: string; average: number | undefined }[];
  selected: readonly [number, number];
  onChange: (window: DateWindow) => void;
  inset: { left: number; right: number };
}

export function PriceHistoryTimeline({
  rows,
  selected,
  onChange,
  inset,
}: PriceHistoryTimelineProps) {
  const { t } = useTranslation();
  const touch = useMediaQuery(COARSE_POINTER_QUERY);
  const [startIndex, endIndex] = selected;
  return (
    <div
      className="w-full touch-pan-y pt-1"
      style={{ height: HEIGHT + 4, paddingLeft: inset.left, paddingRight: inset.right }}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={rows}
          margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <Brush
            dataKey="date"
            height={HEIGHT}
            startIndex={startIndex}
            endIndex={endIndex}
            travellerWidth={touch ? TOUCH_TRAVELLER_WIDTH : TRAVELLER_WIDTH}
            stroke="var(--color-line-bright)"
            fill="var(--color-panel)"
            ariaLabel={t('market.priceHistory.timeline')}
            tickFormatter={(date: string) => formatDateWithYear(date)}
            onChange={(next) => {
              const from = rows[next.startIndex ?? startIndex]?.date;
              const to = rows[next.endIndex ?? endIndex]?.date;
              if (next.startIndex === startIndex && next.endIndex === endIndex) return;
              if (from && to) onChange({ from, to });
            }}
          >
            <ComposedChart data={rows} accessibilityLayer={false}>
              <Line
                isAnimationActive={false}
                dataKey="average"
                stroke={PRIMARY_REGION_STROKE.color}
                dot={false}
                connectNulls
              />
            </ComposedChart>
          </Brush>
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
