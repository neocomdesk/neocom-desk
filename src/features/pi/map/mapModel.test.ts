import { describe, it, expect } from 'vitest';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { pi } from './mapFixtures.testutil';
import { buildMapGraph, canMake } from './mapModel';

const graph = buildMapGraph(pi);
const id = (name: string) => {
  const hit = [...graph.byId.values()].find((p) => p.name === name);
  if (!hit) throw new Error(`no ${name}`);
  return hit.typeId;
};
const set = (...types: PlanetType[]): ReadonlySet<PlanetType> => new Set(types);

describe('buildMapGraph', () => {
  it('has the six columns of the real graph, P1 in the order of its raw', () => {
    expect(graph.tiers[0].length).toBe(pi.raw.length);
    expect(graph.tiers[1].length).toBe(pi.raw.length);
    expect(graph.tiers[0].map((p) => p.name)).toEqual(
      [...graph.tiers[0].map((p) => p.name)].sort((a, b) => a.localeCompare(b))
    );
    graph.tiers[1].forEach((p, i) => expect(p.inputs).toEqual([graph.tiers[0][i].typeId]));
    expect(graph.tiers[4].length).toBeGreaterThan(0);
    expect(graph.planetTypes).toHaveLength(8);
  });
});

describe('canMake', () => {
  it('needs every raw under it from the ticked planet types', () => {
    const coolant = id('Coolant');
    expect(canMake(graph, coolant, set('temperate', 'barren'))).toBe(false);
    expect(
      canMake(
        graph,
        coolant,
        set('barren', 'gas', 'ice', 'lava', 'oceanic', 'plasma', 'storm', 'temperate')
      )
    ).toBe(true);
    expect(canMake(graph, id('Water'), set('oceanic'))).toBe(true);
    expect(canMake(graph, id('Water'), set('lava'))).toBe(false);
  });

  it('needs a host for a P4 on top of its raws', () => {
    const p4 = graph.tiers[4][0];
    const noHost = new Set(
      graph.planetTypes.filter((t) => !pi.schematics[p4.typeId].planetTypes.includes(t))
    );
    expect(canMake(graph, p4.typeId, noHost)).toBe(false);
    expect(canMake(graph, p4.typeId, new Set(graph.planetTypes))).toBe(true);
  });
});
