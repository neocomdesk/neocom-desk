import { chartLabelWidthPx } from '@/lib/chartLabelFit';
import { rootFontScale } from '@/lib/fontScale';

export const STACK_BELOW_PX = 520;
const BAR_PAD_PX = 8;
const MIN_NAME_CHARS = 3;
const TICK_GAP_PX = 6;
export const TICK_LABEL_MAX_PERCENT = 90;

export const timelineStacks = (widthPx: number, scale: number = rootFontScale()): boolean =>
  widthPx > 0 && widthPx < STACK_BELOW_PX * scale;

export function barNameShows(
  label: string,
  barPx: number,
  scale: number = rootFontScale()
): boolean {
  if (barPx <= 0) return true;
  const chars = [...label];
  const shortest =
    chars.length <= MIN_NAME_CHARS ? label : `${chars.slice(0, MIN_NAME_CHARS).join('')}…`;
  return chartLabelWidthPx(shortest, scale) + BAR_PAD_PX * scale <= barPx;
}

interface Tick {
  atMs: number;
  label: string;
  datedLabel?: string;
}

interface TickAxis {
  from: number;
  to: number;
}

function tickStride(ticks: readonly Tick[], axis: TickAxis, plotPx: number, scale: number): number {
  const span = axis.to - axis.from;
  if (plotPx <= 0 || span <= 0 || ticks.length < 2) return 1;
  const pitchPx = Math.min(
    ...ticks.slice(1).map((tick, i) => ((tick.atMs - ticks[i]!.atMs) / span) * plotPx)
  );
  const widestPx = Math.max(...ticks.map((tick) => chartLabelWidthPx(tick.label, scale)));
  return Math.max(1, Math.ceil((widestPx + TICK_GAP_PX * scale) / pitchPx));
}

export function labelledTicks<T extends Tick>(
  ticks: readonly T[],
  axis: TickAxis,
  plotPx: number,
  scale: number = rootFontScale()
): T[] {
  const stride = tickStride(ticks, axis, plotPx, scale);
  return ticks.filter((_, i) => i % stride === 0);
}

export function datedTicks<T extends Tick>(
  ticks: readonly T[],
  axis: TickAxis,
  plotPx: number,
  scale: number = rootFontScale()
): T[] {
  const dated = ticks.map((tick) => ({ ...tick, label: tick.datedLabel ?? tick.label }));
  const fitsPlot = dated.every((tick) => {
    const share = (tick.atMs - axis.from) / (axis.to - axis.from);
    return (
      share * 100 > TICK_LABEL_MAX_PERCENT ||
      share * plotPx + chartLabelWidthPx(tick.label, scale) + TICK_GAP_PX * scale <= plotPx
    );
  });
  const thins = tickStride(dated, axis, plotPx, scale) > tickStride(ticks, axis, plotPx, scale);
  return plotPx > 0 && fitsPlot && !thins ? dated : [...ticks];
}
