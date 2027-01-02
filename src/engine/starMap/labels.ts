import type { Size } from './camera';

export interface LabelCandidate {
  id: number;
  x: number;
  y: number;
  width: number;
  strong: boolean;
  height?: number;
  shortWidth?: number;
  short?: boolean;
  leftX?: number;
  level?: boolean;
  overDots?: 'first' | 'last';
  clearCircles?: boolean;
}

export const LABEL_HEIGHT = 15;
const STRONG_OFFSETS = [0, LABEL_HEIGHT - 1, 1 - LABEL_HEIGHT, 2 * (LABEL_HEIGHT - 1)];
const SIDE_OFFSETS = STRONG_OFFSETS.slice(0, 3);
const NUDGE_PX = 16;
const MIDDLE_OFFSET = 1.3 * LABEL_HEIGHT;
const CELL = 64;
const PAD = 2;
const AREA_PER_NAME_PX = 7000 / 3;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  soft?: boolean;
  circle?: boolean;
}

export function placeLabels<C extends LabelCandidate>(
  candidates: readonly C[],
  blocked: readonly Box[] = []
): C[] {
  const grid = new Map<string, Box[]>();
  const cells = (b: Box) => {
    const out: string[] = [];
    for (let cx = Math.floor(b.x / CELL); cx <= Math.floor((b.x + b.w) / CELL); cx++)
      for (let cy = Math.floor(b.y / CELL); cy <= Math.floor((b.y + b.h) / CELL); cy++)
        out.push(`${cx},${cy}`);
    return out;
  };
  const clashes = (b: Box, overDots: boolean, clearCircles: boolean) =>
    cells(b).some((key) =>
      (grid.get(key) ?? []).some(
        (o) =>
          !(overDots && o.soft) &&
          (clearCircles || !o.circle) &&
          b.x < o.x + o.w &&
          o.x < b.x + b.w &&
          b.y < o.y + o.h &&
          o.y < b.y + b.h
      )
    );
  const add = (b: Box) => {
    for (const key of cells(b)) {
      const cell = grid.get(key);
      if (cell) cell.push(b);
      else grid.set(key, [b]);
    }
  };
  blocked.forEach(add);
  const spotsFor = ({ x, leftX, width, strong, level }: C) => {
    if (leftX === undefined) return (strong ? STRONG_OFFSETS : [0]).map((dy) => ({ x, dy }));
    const left = leftX - width;
    if (level)
      return [
        { x, dy: 0 },
        { x: left, dy: 0 },
      ];
    const middle = (x + left) / 2;
    return [
      ...SIDE_OFFSETS.flatMap((dy) => [
        { x, dy },
        { x: left, dy },
      ]),
      ...SIDE_OFFSETS.map((dy) => ({ x: x + NUDGE_PX, dy })),
      { x: middle, dy: MIDDLE_OFFSET },
      { x: middle, dy: -MIDDLE_OFFSET },
    ];
  };
  const fit = (c: C, overDots = false): C | null => {
    const h = c.height ?? LABEL_HEIGHT;
    for (const { x, dy } of spotsFor(c)) {
      const box = { x: x - PAD, y: c.y + dy - h / 2, w: c.width + 2 * PAD, h };
      if (clashes(box, overDots, c.clearCircles ?? false)) continue;
      add(box);
      return { ...c, x, y: c.y + dy };
    }
    return null;
  };
  const placed: C[] = [];
  for (const c of candidates) {
    const short = c.shortWidth === undefined ? null : { ...c, width: c.shortWidth, short: true };
    const coversFirst = c.overDots === 'first';
    const p =
      fit(c) ??
      (coversFirst ? fit(c, true) : null) ??
      (short && fit(short)) ??
      (short && coversFirst ? fit(short, true) : null) ??
      (c.overDots === 'last' ? (fit(c, true) ?? (short && fit(short, true))) : null);
    if (p) placed.push(p);
  }
  return placed;
}

export function roomForNames(visibleSystems: number, view: Size): boolean {
  return visibleSystems <= (view.width * view.height) / AREA_PER_NAME_PX;
}

export function labelOrder(
  visible: readonly number[],
  rank: ReadonlyMap<number, number>,
  zoomIds: ReadonlySet<number>,
  room: boolean
): { important: number[]; rest: number[] } {
  const shown = new Set(visible);
  const important = [...rank.keys()]
    .filter((id) => shown.has(id))
    .sort((a, b) => rank.get(a)! - rank.get(b)!);
  if (!room) return { important, rest: [] };
  const rest = visible.filter((id) => !rank.has(id));
  return {
    important,
    rest: [...rest.filter((id) => zoomIds.has(id)), ...rest.filter((id) => !zoomIds.has(id))],
  };
}

export interface LabelSource {
  labelIds?: readonly number[];
  labelGap?: number;
  labelNotes?: ReadonlyMap<number, string>;
  focusNotes?: ReadonlyMap<number, string>;
}

export function labelMarks(input: {
  selectedId: number | null;
  neighbourIds: readonly number[];
  hoverId: number | null;
  sources: readonly LabelSource[];
}): {
  rank: ReadonlyMap<number, number>;
  gap: ReadonlyMap<number, number>;
  notes: ReadonlyMap<number, string>;
} {
  const rank = new Map<number, number>();
  const gap = new Map<number, number>();
  const notes = new Map<number, string>();
  const mark = (id: number | null, r: number) => {
    if (id !== null && !rank.has(id)) rank.set(id, r);
  };
  const focused = new Set([input.selectedId, input.hoverId]);
  const focusNotes = new Map<number, string>();
  mark(input.selectedId, 0);
  for (const o of input.sources) {
    for (const id of o.labelIds ?? []) {
      mark(id, 1);
      if (o.labelGap) gap.set(id, Math.max(gap.get(id) ?? 0, o.labelGap));
    }
    for (const [id, note] of o.labelNotes ?? []) notes.set(id, note);
    for (const [id, note] of o.focusNotes ?? []) if (focused.has(id)) focusNotes.set(id, note);
  }
  for (const id of input.neighbourIds) mark(id, 2);
  mark(input.hoverId, 2);
  for (const [id, note] of focusNotes) {
    const before = notes.get(id);
    notes.set(id, before ? `${before} · ${note}` : note);
  }
  return { rank, gap, notes };
}
