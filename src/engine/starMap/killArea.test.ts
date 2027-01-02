import { describe, expect, it } from 'vitest';
import { buildStarMapModel } from './model';
import { killArea } from './killArea';

const FRAME = { width: 400, height: 240, pad: 30, gap: 50 };

function chain(ids: readonly number[], extra: Record<number, number[]> = {}) {
  const jumps: Record<number, number[]> = {};
  ids.forEach((id, i) => {
    jumps[id] = [ids[i - 1], ids[i + 1]].filter((n): n is number => n !== undefined);
  });
  for (const [id, near] of Object.entries(extra)) {
    jumps[Number(id)] = [...(jumps[Number(id)] ?? []), ...near];
    for (const n of near) jumps[n] = [...(jumps[n] ?? []), Number(id)];
  }
  const all = Object.keys(jumps).map(Number);
  return buildStarMapModel(
    {
      size: 1000,
      systems: all.flatMap((id) => [id, id * 10, (id % 3) * 10, 1]),
      regions: { 1: 'Region' },
      constellations: { 1: 'Constellation' },
      regionFactions: {},
    },
    all.map((id) => ({ id, name: `S${id}`, security: 0.3, regionId: 1 })),
    jumps
  );
}

describe('killArea', () => {
  it('draws the systems within two jumps and the gates between them, inside the frame', () => {
    const area = killArea(chain([1, 2, 3, 4, 5, 6, 7]), 4, FRAME)!;
    expect(area.radius).toBe(2);
    expect(area.nodes.map(({ system }) => system.id).sort()).toEqual([2, 3, 4, 5, 6]);
    expect(area.edges).toHaveLength(4);
    for (const { x, y } of area.nodes) {
      expect(x).toBeGreaterThanOrEqual(FRAME.pad - 0.01);
      expect(x).toBeLessThanOrEqual(FRAME.width - FRAME.pad + 0.01);
      expect(y).toBeGreaterThanOrEqual(FRAME.pad - 0.01);
      expect(y).toBeLessThanOrEqual(FRAME.height - FRAME.pad + 0.01);
    }
  });

  it('falls back to one jump in a crowded area', () => {
    const crowd = Array.from({ length: 20 }, (_, i) => 100 + i);
    const area = killArea(chain([1, 2, 3], { 3: crowd }), 2, FRAME)!;
    expect(area.radius).toBe(1);
    expect(area.nodes).toHaveLength(3);
  });

  it('puts a name above its dot when a neighbour’s name would run into it', () => {
    const model = chain([1, 2]);
    const narrow = killArea(model, 1, { width: 120, height: 70, pad: 30, gap: 1 })!;
    const wide = killArea(model, 1, { ...FRAME, height: 70 })!;
    expect(narrow.nodes.map((node) => node.labelAbove)).toEqual([false, true]);
    expect(wide.nodes.map((node) => node.labelAbove)).toEqual([false, false]);
  });

  it('has no map for a system that is not on the Star Map', () => {
    expect(killArea(chain([1, 2]), 31000005, FRAME)).toBeNull();
  });
});
