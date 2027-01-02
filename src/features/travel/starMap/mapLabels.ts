import { clamp } from '@/engine/math';
import { toScreen } from '@/engine/starMap/camera';
import {
  LABEL_HEIGHT,
  labelMarks,
  labelOrder,
  placeLabels,
  roomForNames,
  type LabelCandidate,
} from '@/engine/starMap/labels';
import type { LabelBox } from '@/engine/starMap/hitTest';
import type { MapExit, MapSystem } from '@/engine/starMap/model';
import {
  ACCENT,
  BADGE_MIN_SCALE,
  BADGE_RADIUS,
  badgeFont,
  badgeRadius,
  dotRadius,
  dotScale,
  drawBadge,
  EXIT_RADIUS,
  halo,
  mapFont,
  markScale,
  TEXT,
  TEXT_DIM,
} from './canvasKit';
import type { FrameState, Projection } from './starMapRender';

const REGION_EDGE_PX = 4;
const NAME_ONLY_BELOW_PX = 640;
const EXIT_LABEL_GAP = 7;

const MAP_LABELS = { regionsWithNames: false, rest: true, bothSides: false, edges: false };
const REGION_LABELS = { ...MAP_LABELS, edges: true };
const WARZONE_LABELS = { regionsWithNames: true, rest: false, bothSides: true, edges: true };

type MapLabel = LabelCandidate &
  ({ kind: 'system' } | { kind: 'region'; text: string } | { kind: 'exit'; exit: MapExit });

export interface ExitBox extends LabelBox {
  exit: MapExit;
}

export interface DrawnLabels {
  regionLabels: LabelBox[];
  exitLabels: ExitBox[];
  systemNames: boolean;
}

const widths = new Map<string, number>();

function textWidth(ctx: CanvasRenderingContext2D, font: string, text: string): number {
  const key = `${font}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    ctx.font = font;
    w = ctx.measureText(text).width;
    widths.set(key, w);
  }
  return w;
}

function regionCandidates(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  font: string,
  fontPx: number
): MapLabel[] {
  const { camera: cam, size } = st;
  const out: MapLabel[] = [];
  const height = fontPx + 4;
  for (const r of st.model.regions) {
    const { x, y } = toScreen(cam, r);
    if (x < 0 || x > size.width || y < 0 || y > size.height) continue;
    const text = r.name.toUpperCase();
    const w = textWidth(ctx, font, text);
    if (w + 2 * REGION_EDGE_PX > size.width) continue;
    out.push({
      kind: 'region',
      id: r.id,
      x: clamp(x - w / 2, REGION_EDGE_PX, size.width - w - REGION_EDGE_PX),
      y: clamp(y, height / 2, size.height - height / 2),
      width: w,
      strong: false,
      overDots: st.model.warzoneView,
      height,
      text,
    });
  }
  return out;
}

const exitTarget = (exit: MapExit) => `→ ${exit.regionName}`;

function exitCandidates(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  fonts: { strong: string; plain: string }
): { hovered: MapLabel[]; selected: MapLabel[]; rest: MapLabel[] } {
  const out = { hovered: [] as MapLabel[], selected: [] as MapLabel[], rest: [] as MapLabel[] };
  const offset = EXIT_LABEL_GAP * markScale(st);
  for (const exit of st.model.exits ?? []) {
    const { x, y } = toScreen(st.camera, exit);
    if (x < 0 || x > st.size.width || y < 0 || y > st.size.height) continue;
    const hovered = exit === st.hoverExit;
    const strong = hovered || exit.from.id === st.selectedId;
    const font = strong ? fonts.strong : fonts.plain;
    const target = textWidth(ctx, font, exitTarget(exit));
    const list = hovered ? out.hovered : strong ? out.selected : out.rest;
    list.push({
      kind: 'exit',
      exit,
      id: exit.id,
      x: x + offset,
      leftX: x - offset,
      level: !strong,
      y,
      width: textWidth(ctx, font, `${exit.name} `) + target,
      shortWidth: strong ? undefined : target,
      strong,
      overDots: strong,
    });
  }
  return out;
}

const edges = ({ width, height }: FrameState['size']) => [
  { x: -200, y: 0, w: 200, h: height },
  { x: width, y: 0, w: 200, h: height },
];

export function drawLabels(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  frame: Projection,
  focus: ReadonlySet<number> | null
): DrawnLabels {
  const { model, layer } = st;
  const systems = model.systems;
  const policy = model.warzoneView ? WARZONE_LABELS : model.regionView ? REGION_LABELS : MAP_LABELS;
  const { rank, gap, notes } = labelMarks({
    selectedId: st.selectedId,
    neighbourIds: st.selectedId === null ? [] : (model.neighbours.get(st.selectedId) ?? []),
    hoverId: st.hoverId,
    sources: [...st.overlays, { labelIds: layer.nameIds }],
  });
  const inDot = new Set(st.overlays.flatMap((o) => [...(o.figureInDotIds ?? [])]));
  const badges = dotScale(st) >= BADGE_MIN_SCALE;
  if (badges) drawMapBadges(ctx, st, frame, focus, inDot);
  const figureOf = (i: number) => {
    const { id } = systems[i];
    if ((badges || inDot.has(id)) && layer.badges[i]) return null;
    return nameOnly.has(id) ? null : layer.figures[i];
  };
  const nameOf = (s: MapSystem) => {
    const note = notes.get(s.id);
    return note ? `${s.name} · ${note}` : s.name;
  };
  const strongFont = mapFont('600 12px');
  const plainFont = mapFont('12px');
  const regionPx = Math.round(clamp(st.camera.z * 160, 11, Math.min(16, st.size.width / 28)));
  const regionFont = mapFont(`600 ${regionPx}px`);
  const zoomIds = new Set(st.overlays.flatMap((o) => [...(o.zoomLabelIds ?? [])]));
  const onScreen = frame.visible.filter(
    (i) =>
      frame.sx[i] >= 0 &&
      frame.sx[i] <= st.size.width &&
      frame.sy[i] >= 0 &&
      frame.sy[i] <= st.size.height
  ).length;
  const room = model.regionView || roomForNames(onScreen, st.size);
  const narrow = st.size.width < NAME_ONLY_BELOW_PX;
  const nameOnly = new Set(
    room || !narrow ? [] : layer.nameIds.filter((id) => id !== st.selectedId && id !== st.hoverId)
  );
  const { important, rest } = labelOrder(
    frame.visible.map((i) => systems[i].id),
    rank,
    zoomIds,
    room
  );
  const systemCandidate = (id: number): MapLabel => {
    const i = model.indexOf.get(id)!;
    const s = systems[i];
    const strong = rank.has(s.id);
    const font = strong ? strongFont : plainFont;
    const fig = figureOf(i);
    const figWidth = fig ? textWidth(ctx, font, fig.text) + 4 : 0;
    const offset =
      (8 + Math.max(gap.get(s.id) ?? 0, badges && layer.badges[i] ? BADGE_RADIUS - 2 : 0)) *
      markScale(st);
    const width = textWidth(ctx, font, nameOf(s)) + figWidth;
    const x = frame.sx[i] + offset;
    const clips = policy === REGION_LABELS && x + width > st.size.width;
    return {
      kind: 'system',
      id: s.id,
      x,
      leftX: (policy.bothSides && strong) || clips ? frame.sx[i] - offset : undefined,
      overDots: policy.bothSides && strong,
      y: frame.sy[i],
      width,
      shortWidth:
        notes.has(s.id) && (s.id === st.hoverId || s.id === st.selectedId)
          ? textWidth(ctx, font, s.name) + figWidth
          : undefined,
      strong,
    };
  };
  const regions =
    (room && !policy.regionsWithNames) || st.depth?.sideOn
      ? []
      : regionCandidates(ctx, st, regionFont, regionPx);
  const scale = dotScale(st);
  const dots = room
    ? frame.visible.map((i) => {
        const r = dotRadius(layer.styles[i].r, scale);
        return {
          x: frame.sx[i] - r,
          y: frame.sy[i] - r,
          w: 2 * r,
          h: 2 * r,
          soft: !rank.has(systems[i].id),
        };
      })
    : [];
  const exitDots = (model.exits ?? []).map((exit) => {
    const r = dotRadius(EXIT_RADIUS, scale);
    const { x, y } = toScreen(st.camera, exit);
    return { x: x - r, y: y - r, w: 2 * r, h: 2 * r, soft: true };
  });
  const exits = exitCandidates(ctx, st, { strong: strongFont, plain: plainFont });
  const placed = placeLabels(
    [
      ...exits.hovered,
      ...important.map(systemCandidate),
      ...exits.selected,
      ...regions,
      ...(narrow ? exits.rest : []),
      ...(policy.rest ? rest : []).map(systemCandidate),
      ...(narrow ? [] : exits.rest),
    ],
    [
      ...(st.controls ? [st.controls] : []),
      ...(policy.edges ? edges(st.size) : []),
      ...dots,
      ...exitDots,
    ]
  );
  const regionLabels: LabelBox[] = [];
  const exitLabels: ExitBox[] = [];
  for (const p of placed) {
    ctx.textAlign = 'left';
    if (p.kind === 'region') {
      ctx.font = regionFont;
      ctx.globalAlpha = 0.6;
      halo(ctx, p.text, p.x, p.y, TEXT_DIM, st.dpr);
      const h = p.height ?? regionPx;
      regionLabels.push({ id: p.id, x: p.x, y: p.y - h / 2, w: p.width, h });
      continue;
    }
    if (p.kind === 'exit') {
      const { exit } = p;
      const font = p.strong ? strongFont : plainFont;
      ctx.font = font;
      ctx.globalAlpha = focus ? 0.3 : 1;
      const name = p.short ? '' : `${exit.name} `;
      if (name) halo(ctx, name, p.x, p.y, p.strong ? TEXT : TEXT_DIM, st.dpr);
      halo(ctx, exitTarget(exit), p.x + textWidth(ctx, font, name), p.y, ACCENT, st.dpr);
      const h = LABEL_HEIGHT;
      exitLabels.push({ id: exit.id, exit, x: p.x, y: p.y - h / 2, w: p.width, h });
      continue;
    }
    const i = model.indexOf.get(p.id)!;
    const s = systems[i];
    const font = p.strong ? strongFont : plainFont;
    ctx.font = font;
    ctx.globalAlpha = focus && !focus.has(s.id) ? 0.3 : 1;
    const name = p.short ? s.name : nameOf(s);
    halo(ctx, name, p.x, p.y, p.strong ? TEXT : TEXT_DIM, st.dpr);
    const fig = figureOf(i);
    if (fig)
      halo(ctx, fig.text, p.x + textWidth(ctx, font, name) + 4, p.y, fig.color ?? TEXT, st.dpr);
  }
  return { regionLabels, exitLabels, systemNames: room };
}

function drawMapBadges(
  ctx: CanvasRenderingContext2D,
  st: FrameState,
  frame: Projection,
  focus: ReadonlySet<number> | null,
  skip: ReadonlySet<number>
): void {
  const { model, layer } = st;
  const scale = markScale(st);
  ctx.save();
  ctx.font = badgeFont();
  for (const i of frame.visible) {
    const id = model.systems[i].id;
    const badge = layer.badges[i];
    if (!badge || skip.has(id)) continue;
    const color = badge.color ?? layer.styles[i].fill ?? layer.styles[i].ring ?? TEXT_DIM;
    ctx.globalAlpha = focus && !focus.has(id) ? 0.3 : 1;
    const r = badgeRadius(ctx, badge.text, scale);
    drawBadge(ctx, frame.sx[i], frame.sy[i], r, color, { text: badge.text, color });
  }
  ctx.restore();
}
