import { describe, expect, it } from 'vitest';
import type { JumpGraph } from '@/engine/route/jumpRoute';
import {
  blocksCloaking,
  stormsBySystem,
  type MetaliminalStorm,
  type StormKind,
} from './metaliminalStorms';

const CHAIN: JumpGraph = new Map(
  [1, 2, 3, 4, 5, 6, 7].map((id) => [id, [id - 1, id + 1].filter((n) => n >= 1 && n <= 7)])
);

function storm(systemId: number, kind: StormKind | null = 'gamma', name = 'Storm') {
  return {
    id: `${kind}-${systemId}`,
    kind,
    name,
    systemId,
    systemName: `S${systemId}`,
    reportedAt: null,
  } satisfies MetaliminalStorm;
}

const strengths = (storms: readonly MetaliminalStorm[]) =>
  [...stormsBySystem(storms, CHAIN)]
    .sort(([a], [b]) => a - b)
    .map(([id, hits]) => [id, hits.map((h) => h.strength)]);

describe('stormsBySystem', () => {
  it('is strong at the centre and 1 jump out, weak 2 and 3 jumps out, nothing at 4', () => {
    expect(strengths([storm(1)])).toEqual([
      [1, ['strong']],
      [2, ['strong']],
      [3, ['weak']],
      [4, ['weak']],
    ]);
  });

  it('names both storms on a shared system, the stronger one first', () => {
    const near = storm(6, 'plasma');
    const far = storm(1, 'electric');
    const at5 = stormsBySystem([far, near], CHAIN).get(4)!;
    expect(at5.map((h) => [h.storm.kind, h.strength])).toEqual([
      ['plasma', 'weak'],
      ['electric', 'weak'],
    ]);
    const at2 = stormsBySystem([near, storm(3, 'gamma'), far], CHAIN).get(5)!;
    expect(at2.map((h) => [h.storm.kind, h.strength])).toEqual([
      ['plasma', 'strong'],
      ['gamma', 'weak'],
    ]);
  });

  it('puts Electric first among equally near storms, as it is the one that stops a cloak', () => {
    const hits = stormsBySystem([storm(1, 'exotic'), storm(3, 'electric')], CHAIN).get(2)!;
    expect(hits.map((h) => h.storm.kind)).toEqual(['electric', 'exotic']);
  });

  it('is empty for a centre outside the gate network', () => {
    expect(stormsBySystem([storm(99)], CHAIN).size).toBe(0);
  });
});

describe('blocksCloaking', () => {
  it('is true for Electric only, strong or weak', () => {
    const hits = stormsBySystem([storm(1, 'electric')], CHAIN);
    expect(blocksCloaking(hits.get(1)![0].storm)).toBe(true);
    expect(blocksCloaking(hits.get(4)![0].storm)).toBe(true);
    expect(blocksCloaking(storm(1, 'gamma'))).toBe(false);
    expect(blocksCloaking(storm(1, null))).toBe(false);
  });
});
