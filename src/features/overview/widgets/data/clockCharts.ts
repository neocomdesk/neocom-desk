import { spanProgress, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { countdownLead } from '@/lib/duration';
import type { ChartTone, RingChartModel, RingTime, TimelineChartModel } from '../charts/types';
import {
  lanesAhead,
  packTrack,
  timelineFrame,
  timelineWindow,
  windowDays,
  type EntityTrack,
  type FrameClock,
  type LaneSpec,
} from './timelineFrame';

const R = 'widgetCharts.common.clockRing';
const MAX_LANE_ROWS = 3;

export interface RingClock extends RingTime {
  color: ChartTone;
}

export function clockRing({ t, now }: FrameClock, { color, ...time }: RingClock): RingChartModel {
  const progress = spanProgress({ atMs: time.atMs, startMs: time.startMs }, now);
  return {
    kind: 'ring',
    fraction: progress.fraction,
    color,
    centre: countdownLead((time.atMs - now) / 1000),
    lines: [time.kind, t(`${R}.${progress.basis}`)],
    time,
    summary: t(`${R}.summary.${progress.basis}`, {
      subject: time.subject,
      kind: time.kind,
      percent: Math.floor(progress.fraction * 100),
    }),
  };
}

export interface KindLane<K extends string> {
  key: K;
  spans: readonly TimelineSpan[];
  tracks?: readonly EntityTrack[];
}

export interface KindLanes<K extends string> {
  lanes: readonly KindLane<K>[];
  label: (kind: K) => string;
  color: (kind: K) => ChartTone;
  moreLanes: (count: number) => string;
  note?: (window: TimeWindow) => string;
  summary: (counts: { ahead: number; days: number; lanes: number }) => string;
}

export function kindLanes<K extends string>(
  clock: FrameClock,
  spec: LaneSpec,
  kinds: KindLanes<K>
): TimelineChartModel | undefined {
  const { t, now } = clock;
  const spansOf = (lane: KindLane<K>) => [
    ...lane.spans,
    ...(lane.tracks ?? []).flatMap((track) => track.spans),
  ];
  const filled = kinds.lanes.filter((lane) => spansOf(lane).length > 0);
  const shown = filled.slice(0, spec.maxLanes);
  const window = timelineWindow(shown.flatMap(spansOf), clock, spec);
  const lanes = shown
    .map(({ key, spans, tracks }) => {
      const pack = (track: EntityTrack) =>
        packTrack(t, track, window, { maxRows: MAX_LANE_ROWS, color: kinds.color(key) });
      return {
        ...pack({ key, spans }),
        label: kinds.label(key),
        ...(tracks && { tracks: tracks.map(pack) }),
      };
    })
    .filter((lane) => [lane, ...(lane.tracks ?? [])].some((track) => track.marks.length > 0));
  if (lanes.length === 0) return undefined;
  const dropped = filled.length - shown.length;
  return {
    kind: 'timeline',
    ...timelineFrame(clock, window, spec.maxTicks),
    lanes,
    ...(dropped > 0 ? { moreLanes: kinds.moreLanes(dropped) } : {}),
    ...(kinds.note && { note: kinds.note(window) }),
    summary: kinds.summary({
      ahead: lanesAhead(lanes, now, window),
      days: windowDays(window, now),
      lanes: lanes.length,
    }),
  };
}
