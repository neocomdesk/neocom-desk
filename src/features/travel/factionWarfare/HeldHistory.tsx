import { useTranslation } from 'react-i18next';
import { EmptyState, Panel } from '@/components/ui';
import { heldHistory, type WarSides } from '@/engine/factionWarfare/warzone';
import type { WarfareDay } from '@/engine/factionWarfare/warfareDoc';
import { FW_COLORS } from '@/engine/starMap/layerScales';
import { formatDateTick } from '@/lib/formatDateTick';
import { createNumberFormat } from '@/lib/numberLocale';

const WIDTH = 1000;
const HEIGHT = 100;

const signed = createNumberFormat({ signDisplay: 'exceptZero' });

export function HeldHistory({ days, sides }: { days: readonly WarfareDay[]; sides: WarSides }) {
  const { t } = useTranslation();
  const history = heldHistory(days, sides);
  if (!history) return null;
  const { faction, points, change } = history;
  const first = points[0];
  const title = t('travel.factionWarfare.historyTitle', {
    faction: t(`travel.starMap.faction.${faction}`),
  });
  const since = formatDateTick(first.date);
  if (points.length < 2)
    return (
      <Panel title={title}>
        <EmptyState
          title={t('travel.factionWarfare.historyStarts', { date: since })}
          hint={t('travel.factionWarfare.historyHint')}
        />
      </Panel>
    );
  const held = points.map((p) => p.held);
  const low = Math.min(...held) - 1;
  const high = Math.max(...held) + 1;
  const step = WIDTH / (points[points.length - 1].day + 1);
  const y = (value: number) => HEIGHT - ((value - low) / (high - low)) * HEIGHT;
  const line = points.map((p, i) => {
    const joins = points[i - 1]?.day === p.day - 1;
    return `${joins ? 'L' : 'M'}${p.day * step},${y(p.held)} H${(p.day + 1) * step}`;
  });
  const summary = t('travel.factionWarfare.historyChange', { change: signed(change), date: since });
  return (
    <Panel title={title} meta={summary}>
      <div className="flex gap-3 text-xs text-text-dim">
        <div className="flex h-28 flex-col justify-between text-right tabular-nums" aria-hidden>
          <span>{high}</span>
          <span>{low}</span>
        </div>
        <div className="min-w-0 flex-1">
          <svg
            role="img"
            aria-label={`${title}: ${summary}`}
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            className="h-28 w-full border-y border-line"
          >
            <path
              d={line.join(' ')}
              fill="none"
              stroke={FW_COLORS[faction]}
              strokeWidth={2}
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <div className="mt-1 flex justify-between">
            <span>{since}</span>
            <span>{formatDateTick(points[points.length - 1].date)}</span>
          </div>
        </div>
      </div>
    </Panel>
  );
}
