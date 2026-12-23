import type { Meta, StoryObj } from '@storybook/react-vite';
import { useTranslation } from 'react-i18next';
import { formatWeekday } from '@/lib/timestamp';
import { calendarLayout } from './calendarGeometry';
import { Chart } from './Chart';
import type { CalendarHeatmapChartModel } from './types';

const meta = {
  title: 'overview/charts/CalendarHeatmap',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const DAYS = 90;
const WEEK_STARTS_ON = 1;
const END = new Date(2026, 10, 28);
const PURCHASES = new Set([12, 41, 67, 83]);
const MISSING = new Set([30]);

const dates = Array.from(
  { length: DAYS },
  (_, i) => new Date(END.getFullYear(), END.getMonth(), END.getDate() - (DAYS - 1 - i))
);

const isWeekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

const walletNet = (date: Date, i: number): number | null => {
  if (MISSING.has(i)) return null;
  if (PURCHASES.has(i)) return -(380 + ((i * 37) % 260)) * 1e6;
  const wobble = ((i * 53) % 17) / 17;
  if (isWeekend(date)) return i % 3 === 0 ? 0 : Math.round((wobble - 0.4) * 30e6);
  return Math.round((40 + wobble * 110) * 1e6);
};

const monthLabels = (days: CalendarHeatmapChartModel['days']) => {
  const { cells } = calendarLayout(days, WEEK_STARTS_ON);
  const seen = new Set<number>();
  return cells.flatMap((cell) => {
    const date = new Date(cell.dayMs);
    if (date.getDate() > 7 || seen.has(date.getMonth())) return [];
    seen.add(date.getMonth());
    return [{ col: cell.col, label: date.toLocaleDateString(undefined, { month: 'short' }) }];
  });
};

const weekdayLabels = [0, 2, 4].map((row) => ({
  row,
  label: formatWeekday(new Date(2026, 10, 2 + row)),
}));

function useModel(): CalendarHeatmapChartModel {
  const { t } = useTranslation();
  const days = dates.map((date, i) => ({
    key: date.toISOString(),
    dayMs: date.getTime(),
    value: walletNet(date, i),
  }));
  return {
    kind: 'calendar',
    days,
    weekStartsOn: WEEK_STARTS_ON,
    weekdayLabels,
    monthLabels: monthLabels(days),
    scale: {
      kind: 'diverging',
      gain: t('widgetCharts.common.calendar.gain'),
      loss: t('widgetCharts.common.calendar.loss'),
    },
    legend: {
      less: t('widgetCharts.common.calendar.less'),
      more: t('widgetCharts.common.calendar.more'),
    },
    note: 'Daily net, last 90 days',
    summary: 'Net positive on most weekdays; four large purchase days.',
  };
}

function Card({ width }: { width?: string }) {
  const model = useModel();
  return (
    <div
      className="rounded-md border border-line bg-panel p-3"
      style={width ? { width } : undefined}
    >
      <Chart model={model} size="L" />
    </div>
  );
}

export const Widths: Story = {
  render: () => (
    <div className="grid max-w-full gap-4 p-4">
      <Card width="min(100%, 440px)" />
      <Card />
    </div>
  ),
};
