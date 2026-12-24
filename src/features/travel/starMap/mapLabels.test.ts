// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import type { StarMapModel } from '@/engine/starMap/model';
import type { PreparedLayer } from './mapBake';
import { drawLabels } from './mapLabels';
import type { FrameState, Projection } from './starMapRender';

const NAMES = ['Hot', 'Quiet'];
const SX = [380, 200];

function drawn(warzoneView: boolean) {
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
  } as unknown as StarMapModel;
  const layer = {
    nameIds: [1],
    badges: [null, null],
    figures: [null, null],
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
    selectedId: null,
    hoverId: null,
    overlays: [],
    depth: null,
    controls: null,
  };
  drawLabels(
    ctx,
    state,
    { visible: [0, 1], sx: SX, sy: [100, 100] } as unknown as Projection,
    null
  );
  return new Map(texts.map(({ text, x }) => [text, x]));
}

describe('drawLabels', () => {
  it('names every system to the right of its dot on a region map, without the region name', () => {
    const labels = drawn(false);
    expect([...labels.keys()].sort()).toEqual(['Hot', 'Quiet']);
    expect(labels.get('Hot')).toBeGreaterThan(SX[0]);
  });

  it('names only marked systems on a warzone map, inside its edges, and names the region', () => {
    const labels = drawn(true);
    expect([...labels.keys()].sort()).toEqual(['Hot', 'METROPOLIS']);
    expect(labels.get('Hot')).toBeLessThan(SX[0]);
  });
});
