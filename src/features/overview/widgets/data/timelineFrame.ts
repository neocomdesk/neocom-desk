import {
  downtimeWindows,
  packLane,
  type PlacedSpan,
  type TimelineSpan,
  type TimeWindow,
} from '@/engine/timeline';
import { dayStart, nextDay, type DayZone } from '@/engine/localDay';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import { formatDateOnly, formatMonthDay, formatWeekday, formatWeekdayDate } from '@/lib/timestamp';
import type { Translate } from '@/lib/translate';
import type {
  AgendaChartModel,
  AgendaRow,
  ChartTone,
  TimelineChartModel,
  TimelineLaneModel,
  TimelineTrackModel,
} from '../charts/types';

const T = 'widgetCharts.common.timeline';

export interface FrameClock {
  t: Translate;
  now: number;
  zone: DayZone;
}

export type TimelineFrame = Pick<
  TimelineChartModel,
  'axis' | 'nowLabel' | 'ticks' | 'bands' | 'bandLabel' | 'bandsHidden'
>;

export const BANDS_MAX_DAYS = 14;
const TICK_STEPS = [1, 2, 7, 14, 28];

const namesWeekday = (dayMs: number, { now, zone }: FrameClock): boolean => {
  const today = dayStart(now, zone);
  return dayMs !== today && dayMs !== nextDay(today, zone) && dayMs - today < 7 * DAY_MS;
};

export function dayLabel(dayMs: number, { t, now, zone }: FrameClock): string {
  const today = dayStart(now, zone);
  if (dayMs === today) return t(`${T}.today`);
  if (dayMs === nextDay(today, zone)) return t(`${T}.tomorrow`);
  return namesWeekday(dayMs, { t, now, zone })
    ? formatWeekday(new Date(dayMs), zone)
    : formatDateOnly(new Date(dayMs), zone);
}

export interface AgendaItem {
  atMs: number;
  startMs?: number;
  untimed?: boolean;
  row: AgendaRow;
}

export function agendaByDay(
  clock: FrameClock,
  items: readonly AgendaItem[],
  summary: string
): AgendaChartModel {
  const days = new Map<number, AgendaChartModel['days'][number]>();
  for (const { atMs, startMs, untimed, row } of [...items].sort((a, b) => a.atMs - b.atMs)) {
    const day = dayStart(Math.max(atMs, clock.now), clock.zone);
    const group = days.get(day) ?? { key: String(day), label: dayLabel(day, clock), rows: [] };
    group.rows.push(untimed ? row : { ...row, atMs, ...(startMs !== undefined && { startMs }) });
    days.set(day, group);
  }
  return { kind: 'agenda', days: [...days.values()], summary };
}

export interface WindowSpec {
  leadMs: number;
  minMs: number;
  capMs?: number;
}

export interface LaneSpec extends WindowSpec {
  maxLanes: number;
  maxTicks: number;
}

export const L_SPEC: LaneSpec = {
  leadMs: 2 * HOUR_MS,
  minMs: 2 * DAY_MS,
  maxLanes: 7,
  maxTicks: 7,
};
export const F_SPEC: LaneSpec = {
  leadMs: 6 * HOUR_MS,
  minMs: 7 * DAY_MS,
  maxLanes: 10,
  maxTicks: 14,
};

export function timelineWindow(
  spans: readonly TimelineSpan[],
  { now, zone }: FrameClock,
  { leadMs, minMs, capMs = Infinity }: WindowSpec
): TimeWindow {
  const latest = Math.max(now, ...spans.map((span) => span.atMs));
  const lastDayEnd = Math.min(nextDay(dayStart(latest, zone), zone), now + capMs);
  return { fromMs: now - leadMs, toMs: Math.max(now + minMs, lastDayEnd) };
}

function tickLabel(dayMs: number, clock: FrameClock): string {
  return dayMs - dayStart(clock.now, clock.zone) < 7 * DAY_MS
    ? dayLabel(dayMs, clock)
    : formatMonthDay(new Date(dayMs), clock.zone);
}

export function timelineFrame(
  clock: FrameClock,
  window: TimeWindow,
  maxTicks = Infinity
): TimelineFrame {
  const { t, now, zone } = clock;
  const days: number[] = [];
  for (let day = nextDay(dayStart(window.fromMs, zone), zone); day < window.toMs;) {
    days.push(day);
    day = nextDay(day, zone);
  }
  const need = Math.ceil(days.length / maxTicks);
  const step = TICK_STEPS.find((s) => s >= need) ?? need;
  const ticks = days
    .filter((_, i) => i % step === 0)
    .map((day) => {
      const datedLabel = namesWeekday(day, clock)
        ? formatWeekdayDate(new Date(day), zone)
        : undefined;
      return {
        key: String(day),
        atMs: day,
        label: tickLabel(day, clock),
        ...(datedLabel && { datedLabel }),
      };
    });
  const long = window.toMs - window.fromMs > BANDS_MAX_DAYS * DAY_MS;
  return {
    axis: { from: window.fromMs, to: window.toMs, now },
    nowLabel: t(`${T}.now`),
    ticks,
    bands: long ? [] : downtimeWindows(window),
    bandLabel: t(long ? `${T}.downtimeHidden` : `${T}.downtime`),
    ...(long ? { bandsHidden: true } : {}),
  };
}

export const laneMore = (t: Translate, hidden: number): { more?: string } =>
  hidden > 0 ? { more: t(`${T}.more`, { count: hidden }) } : {};

export const windowDays = (window: TimeWindow, now: number) =>
  Math.round((window.toMs - now) / DAY_MS);

export const marksAhead = (marks: readonly PlacedSpan[], now: number, window: TimeWindow) =>
  marks.filter((mark) => mark.atMs >= now && mark.atMs <= window.toMs).length;

export const lanesAhead = (
  lanes: readonly Pick<TimelineLaneModel, 'marks' | 'tracks'>[],
  now: number,
  window: TimeWindow
) =>
  lanes
    .flatMap((lane) => [lane, ...(lane.tracks ?? [])])
    .reduce((sum, track) => sum + marksAhead(track.marks, now, window), 0);

export interface EntityTrack {
  key: string;
  spans: readonly (TimelineSpan & { color?: ChartTone })[];
  detail?: string;
  color?: ChartTone;
}

export function packTrack(
  t: Translate,
  track: EntityTrack,
  window: TimeWindow,
  { maxRows, color }: { maxRows: number; color: ChartTone }
): TimelineTrackModel {
  const packed = packLane(track.spans, window, maxRows);
  const colors = new Map(
    track.spans.flatMap((span) => (span.color ? [[span.key, span.color]] : []))
  );
  return {
    key: track.key,
    color: track.color ?? color,
    rows: packed.rows,
    marks: packed.marks.map((mark) => {
      const own = colors.get(mark.key);
      return own ? { ...mark, color: own } : mark;
    }),
    ...(track.detail === undefined ? {} : { detail: track.detail }),
    ...laneMore(t, packed.hidden),
  };
}

export interface EntityLane extends EntityTrack {
  label: string;
  tracks?: readonly EntityTrack[];
}

export interface EntityLanes {
  lanes: readonly EntityLane[];
  maxLanes: number;
  maxRows: number;
  maxTicks?: number;
  color: ChartTone;
  note: string;
  moreLanes?: (count: number) => string;
  summary: (counts: { ahead: number; shown: number; days: number }) => string;
}

const weightOf = (lane: EntityLane) => 1 + (lane.tracks?.length ?? 0);

export function capLanes<T extends EntityLane>(
  lanes: readonly T[],
  maxLanes: number
): { shown: T[]; dropped: number } {
  const shown: T[] = [];
  let used = 0;
  for (const lane of lanes) {
    used += weightOf(lane);
    if (used > maxLanes) break;
    shown.push(lane);
  }
  const first = lanes[0];
  if (shown.length === 0 && first) {
    shown.push({ ...first, tracks: first.tracks?.slice(0, maxLanes - 1) });
  }
  return { shown, dropped: lanes.length - shown.length };
}

export function entityLanes(
  clock: FrameClock,
  window: TimeWindow,
  spec: EntityLanes
): TimelineChartModel {
  const { t, now } = clock;
  const { shown, dropped } = capLanes(spec.lanes, spec.maxLanes);
  const trackOf = (track: EntityTrack) => packTrack(t, track, window, spec);
  const lanes = shown.map((lane) => ({
    ...trackOf(lane),
    label: lane.label,
    ...(lane.tracks?.length ? { tracks: lane.tracks.map(trackOf) } : {}),
  }));
  const ahead = lanesAhead(lanes, now, window);
  return {
    kind: 'timeline',
    ...timelineFrame(clock, window, spec.maxTicks),
    lanes,
    ...(dropped > 0 && spec.moreLanes ? { moreLanes: spec.moreLanes(dropped) } : {}),
    note: spec.note,
    summary: spec.summary({ ahead, shown: shown.length, days: windowDays(window, now) }),
  };
}
