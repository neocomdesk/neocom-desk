import type { CharacterBoardItem, CharacterBoardItemKind } from '@/engine/character/board';
import { spanInWindow, type TimelineSpan, type TimeWindow } from '@/engine/timeline';
import { DAY_MS } from '@/lib/age';
import { KIND_LABEL } from '@/features/character/calendarKindLabels';
import { comingUpEventSeverity } from '../../data/boardSeverity';
import type { ChartModel } from '../charts/types';
import type { WidgetSize } from '../kinds';
import { joinNotes } from './builderKit';
import { clockRing, kindLanes, type KindLane } from './clockCharts';
import { agendaByDay, F_SPEC, L_SPEC, type FrameClock, type LaneSpec } from './timelineFrame';

const C = 'widgetCharts.comingUp';
const CHARACTER_ROWS = { L: 5, F: 10 };

interface BoardSpan extends TimelineSpan {
  item: CharacterBoardItem;
}

interface ChartInput extends FrameClock {
  items: readonly CharacterBoardItem[];
  timelineItems?: readonly CharacterBoardItem[];
  next: CharacterBoardItem;
  countdown: (item: CharacterBoardItem) => string;
  days: number | undefined;
}

const reachOf = ({ now, days }: ChartInput): TimeWindow => ({
  fromMs: -Infinity,
  toMs: days === undefined ? Infinity : now + days * DAY_MS,
});

const laterNote = (t: ChartInput['t'], later: number) =>
  later > 0 ? t(`${C}.later`, { count: later }) : undefined;

const labelOf = (item: CharacterBoardItem) =>
  item.characterName ? `${item.subject} · ${item.characterName}` : item.subject;

const spanOf = (item: CharacterBoardItem): BoardSpan => ({
  item,
  key: item.id,
  label: labelOf(item),
  ...(item.range
    ? { atMs: item.range.endMs, startMs: item.range.startMs }
    : { atMs: item.deadlineMs, startMs: item.startMs }),
});

const inReach = (item: CharacterBoardItem, input: ChartInput) =>
  spanInWindow(spanOf(item), reachOf(input));

const ring = (input: ChartInput) =>
  !inReach(input.next, input)
    ? agenda(input)
    : clockRing(input, {
        atMs: input.next.deadlineMs,
        startMs: input.next.startMs,
        subject: labelOf(input.next),
        kind: input.t(KIND_LABEL[input.next.kind]),
        color: input.next.kind,
      });

function agenda(input: ChartInput): ChartModel {
  const shown = input.items.filter((item) => inReach(item, input));
  const chart = agendaByDay(
    input,
    shown.map((item) => ({
      atMs: item.deadlineMs,
      row: {
        key: item.id,
        label: labelOf(item),
        when: input.countdown(item),
        clock: item.kind,
        tone: comingUpEventSeverity(item.deadlineMs, input.now),
      },
    })),
    input.t(`${C}.agenda.summary`, { count: shown.length })
  );
  const note = joinNotes(
    shown.length === 0 && input.t(`${C}.agenda.none`, { days: input.days }),
    laterNote(input.t, input.items.length - shown.length)
  );
  return note ? { ...chart, note } : chart;
}

export function timelineSpans(
  items: readonly CharacterBoardItem[],
  fromMs: number
): Map<CharacterBoardItemKind, BoardSpan[]> {
  const ranged = new Set(items.filter((item) => item.range).map((item) => item.sourceId));
  const groups = new Map<CharacterBoardItemKind, { soonest: number; spans: BoardSpan[] }>();
  for (const item of items) {
    if (item.muted && item.detailId !== undefined && ranged.has(item.detailId)) continue;
    const span = spanOf(item);
    if (span.atMs < fromMs) continue;
    const group = groups.get(item.kind) ?? { soonest: item.deadlineMs, spans: [] };
    group.soonest = Math.min(group.soonest, item.deadlineMs);
    group.spans.push(span);
    groups.set(item.kind, group);
  }
  return new Map(
    [...groups]
      .sort(([, a], [, b]) => a.soonest - b.soonest)
      .map(([kind, group]) => [kind, group.spans])
  );
}

function skillLane(
  { t, now }: ChartInput,
  spans: readonly BoardSpan[],
  maxCharacters: number
): KindLane<CharacterBoardItemKind> {
  const key = 'skillTraining';
  const byCharacter = new Map<number | undefined, BoardSpan[]>();
  for (const span of spans) {
    const own = byCharacter.get(span.item.characterId) ?? [];
    own.push(span);
    byCharacter.set(span.item.characterId, own);
  }
  if (byCharacter.size < 2) return { key, spans };
  const nextFinish = (own: readonly BoardSpan[]) =>
    Math.min(...own.filter((span) => span.atMs > now).map((span) => span.atMs));
  const ranked = [...byCharacter].sort(([, a], [, b]) => {
    const [first, second] = [nextFinish(a), nextFinish(b)];
    return first === second ? 0 : first - second;
  });
  const rows = ranked.map(([characterId, own]) => ({
    key: `${key}:${characterId}`,
    detail: own[0]!.item.characterName,
    spans: own.map((span) => ({ ...span, label: span.item.subject })),
  }));
  const left = rows.length - maxCharacters;
  const more = {
    key: `${key}:more`,
    detail: t('widgetCharts.training.lanes.moreCharacters', { count: left }),
    spans: [],
  };
  return { key, spans: [], tracks: [...rows.slice(0, maxCharacters), ...(left > 0 ? [more] : [])] };
}

function timeline(input: ChartInput, spec: LaneSpec, maxCharacters: number): ChartModel {
  const { t, now } = input;
  const groups = timelineSpans(input.timelineItems ?? input.items, now - spec.leadMs);
  const reach = reachOf(input);
  const window = input.days === undefined ? spec : { ...spec, capMs: input.days * DAY_MS };
  const chart = kindLanes(input, window, {
    lanes: [...groups].map(([key, all]) => {
      const spans = all.filter((span) => spanInWindow(span, reach));
      return key === 'skillTraining' ? skillLane(input, spans, maxCharacters) : { key, spans };
    }),
    label: (kind) => t(KIND_LABEL[kind]),
    color: (kind) => kind,
    moreLanes: (count) => t(`${C}.timeline.moreLanes`, { count }),
    summary: ({ ahead, days, lanes }) => t(`${C}.timeline.summary`, { count: ahead, days, lanes }),
  });
  return chart ?? agenda(input);
}

export function comingUpCharts(input: ChartInput): Partial<Record<WidgetSize, ChartModel>> {
  return {
    S: ring(input),
    M: agenda(input),
    L: timeline(input, L_SPEC, CHARACTER_ROWS.L),
    F: timeline(input, F_SPEC, CHARACTER_ROWS.F),
  };
}
