// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { MapExit, StarMapModel } from '@/engine/starMap/model';
import type { PreparedLayer } from './mapBake';
import { drawLabels } from './mapLabels';
import type { FrameState, Projection } from './starMapRender';

const NAMES = ['Hot', 'Quiet'];
const SX = [380, 200];

const EXIT = {
  id: 9,
  name: 'Out',
  x: 60,
  y: 200,
  regionId: 2,
  regionName: 'Far',
  from: { id: 2 },
} as MapExit;

function drawn(
  warzoneView: boolean,
  {
    exits,
    hoverExit,
    selectedId = null,
    badge = null,
    controls = null,
    figure = null,
    longFigure,
    overlays = [],
  }: {
    exits?: MapExit[];
    hoverExit?: MapExit;
    selectedId?: number | null;
    badge?: { text: string } | null;
    controls?: FrameState['controls'];
    figure?: { text: string } | null;
    longFigure?: boolean;
    overlays?: FrameState['overlays'];
  } = {}
) {
  const texts: { text: string; x: number }[] = [];
  const ctx = new Proxy({} as CanvasRenderingContext2D, {
    get: (target, key) => {
      if (key === 'measureText') return (text: string) => ({ width: text.length * 8 });
      if (key === 'fillText') return (text: string, x: number) => texts.push({ text, x });
      return key in target ? target[key as keyof typeof target] : () => undefined;
    },
    set: (target, key, value) => Reflect.set(target, key, value),
  });
  const systems = NAMES.map((name, i) => ({
    id: i + 1,
    name,
    x: SX[i],
    y: 100,
    security: 0.3,
    regionId: 1,
    constellationId: 1,
  }));
  const model = {
    systems,
    byId: new Map(systems.map((s) => [s.id, s])),
    indexOf: new Map(systems.map((s, i) => [s.id, i])),
    neighbours: new Map(),
    regions: [{ id: 1, name: 'Metropolis', x: 200, y: 250 }],
    regionView: true,
    warzoneView,
    exits,
  } as unknown as StarMapModel;
  const layer = {
    nameIds: [1],
    badges: [badge, badge],
    figures: [figure, null],
    longFigure,
    styles: [
      { fill: '#fff', r: 4 },
      { fill: '#fff', r: 4 },
    ],
  } as unknown as PreparedLayer;
  const state: FrameState = {
    model,
    layer,
    size: { width: 400, height: 300 },
    dpr: 1,
    camera: { x: 0, y: 0, z: 1 },
    selectedId,
    hoverId: null,
    hoverExit,
    overlays,
    depth: null,
    controls,
  };
  const { exitLabels } = drawLabels(
    ctx,
    state,
    { visible: [0, 1], sx: SX, sy: [100, 100] } as unknown as Projection,
    null
  );
  return { labels: new Map(texts.map(({ text, x }) => [text, x])), exitLabels };
}

describe('drawLabels', () => {
  it('keeps the note when it drops a long figure', () => {
    const figure = { text: 'x'.repeat(60) };
    const overlays = [{ labelNotes: new Map([[1, 'exit']]) }] as unknown as FrameState['overlays'];
    const { labels } = drawn(false, { figure, longFigure: true, overlays, selectedId: 1 });

    expect([...labels.keys()]).toContain('Hot · exit');
  });

  it('drops a long figure rather than the name when both do not fit', () => {
    const figure = { text: 'x'.repeat(60) };
    const names = (longFigure?: boolean) => [...drawn(false, { figure, longFigure }).labels.keys()];

    expect(names()).not.toContain('Hot');
    expect(names(true)).toContain('Hot');
    expect(names(true)).not.toContain(figure.text);
  });

  it('names every system on a region map, without the region name, flipping one that would clip', () => {
    const { labels } = drawn(false);
    expect([...labels.keys()].sort()).toEqual(['Hot', 'Quiet']);
    expect(labels.get('Quiet')).toBeGreaterThan(SX[1]);
    expect(labels.get('Hot')).toBeLessThan(SX[0]);
  });

  it('names only marked systems on a warzone map, inside its edges, and names the region', () => {
    const { labels, exitLabels } = drawn(true);
    expect([...labels.keys()].sort()).toEqual(['Hot', 'METROPOLIS']);
    expect(labels.get('Hot')).toBeLessThan(SX[0]);
    expect(exitLabels).toEqual([]);
  });

  it('names an exit by its system and region, and says where the name sits', () => {
    const { labels, exitLabels } = drawn(false, { exits: [EXIT] });
    expect([...labels.keys()]).toEqual(expect.arrayContaining(['Out ', '→ Far']));
    expect(exitLabels.map((l) => l.exit)).toEqual([EXIT]);
  });

  it('falls back to the region alone where only that fits', () => {
    const long = { ...EXIT, name: 'A system with a name far too long for this narrow little map' };
    const { labels, exitLabels } = drawn(false, { exits: [long] });
    expect([...labels.keys()]).toContain('→ Far');
    expect([...labels.keys()]).not.toContain(`${long.name} `);
    expect(exitLabels[0].w).toBe('→ Far'.length * 8);
  });

  it('never shows less for an exit once it is hovered or its border system is selected', () => {
    const long = { ...EXIT, name: 'A system with a name far too long for this narrow little map' };
    for (const state of [{ hoverExit: long }, { selectedId: long.from.id }]) {
      const { labels } = drawn(false, { exits: [long], ...state });
      expect([...labels.keys()]).toContain('→ Far');
    }
  });

  it("keeps the selected system's name where it was when its exit is hovered", () => {
    const beside = { ...EXIT, x: 212, y: 100 };
    const controls = { x: 205, y: 108, w: 195, h: 192 };
    const nameX = (hoverExit?: MapExit) =>
      drawn(false, { exits: [beside], selectedId: beside.from.id, hoverExit, controls }).labels.get(
        'Quiet'
      );
    expect(nameX()).toBeLessThan(SX[1]);
    expect(nameX(beside)).toBe(nameX());
  });

  it('keeps an exit name off the whole circle drawn round a system, not just its dot', () => {
    const beside = { ...EXIT, x: 98, y: 100 };
    const right = (badge: { text: string } | null) => {
      const [box] = drawn(false, { exits: [beside], badge }).exitLabels;
      return box.x + box.w;
    };
    expect(right(null)).toBeGreaterThan(beside.x);
    expect(right({ text: '0.2' })).toBeLessThan(beside.x);
  });

  it('keeps an exit name inside the map', () => {
    const { exitLabels } = drawn(false, { exits: [{ ...EXIT, x: 390 }] });
    expect(exitLabels[0].x + exitLabels[0].w).toBeLessThan(390);
  });

  it('names an exit that had no room once the pointer is on it', () => {
    const crowd = Array.from({ length: 12 }, (_, i) => ({
      ...EXIT,
      id: 20 + i,
      name: `Crowd ${i}`,
    }));
    const last = crowd[11];
    const named = (exits: MapExit[], hoverExit?: MapExit) =>
      drawn(false, { exits, hoverExit }).exitLabels.map((l) => l.exit);
    expect(named(crowd)).not.toContain(last);
    expect(named(crowd, last)).toContain(last);
  });
});
