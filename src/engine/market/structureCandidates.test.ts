import { describe, expect, it } from 'vitest';
import {
  pickStructures,
  STRUCTURE_CHECK_LIMIT,
  type StructureScope,
  type StructureSources,
} from './structureCandidates';

const KEEPSTAR = 35834;
const ASTRAHUS = 35832;
const SYSTEM_REGIONS = new Map([
  [1, { regionId: 10 }],
  [2, { regionId: 10 }],
  [3, { regionId: 20 }],
]);

const scope = (extra: Partial<StructureScope> = {}): StructureScope => ({
  regionId: null,
  allowedSystems: null,
  systemRegions: SYSTEM_REGIONS,
  distanceOf: (systemId) => systemId,
  ...extra,
});
const sources = (extra: Partial<StructureSources> = {}): StructureSources => ({
  added: [],
  visited: [],
  known: [],
  ...extra,
});
const place = (id: number, systemId: number) => ({ id, systemId, name: `S${id}` });
const ids = (result: ReturnType<typeof pickStructures>) => result.candidates.map(({ id }) => id);

describe('pickStructures', () => {
  it('keeps only structures in the chosen region', () => {
    const known = [place(100, 1), place(101, 3)];
    expect(ids(pickStructures(sources({ known }), scope({ regionId: 10 })))).toEqual([100]);
  });

  it('keeps only structures in the allowed systems', () => {
    const known = [place(100, 1), place(101, 2)];
    expect(
      ids(pickStructures(sources({ known }), scope({ allowedSystems: new Set([2]) })))
    ).toEqual([101]);
  });

  it('lists a structure once: added, then used, then public, each nearest first', () => {
    const result = pickStructures(
      sources({
        added: [place(300, 3)],
        visited: [
          { ...place(200, 2), typeId: KEEPSTAR },
          { ...place(300, 3), typeId: KEEPSTAR },
        ],
        known: [place(100, 1), place(200, 2)],
      }),
      scope()
    );
    expect(ids(result)).toEqual([300, 200, 100]);
    expect(result.candidates[0].added).toBe(true);
    expect(result.candidates[1].added).toBe(false);
  });

  it('ignores visited structures too small to hold a market', () => {
    const visited = [{ ...place(200, 1), typeId: ASTRAHUS }];
    expect(ids(pickStructures(sources({ visited }), scope()))).toEqual([]);
  });

  it('puts structures at an unknown distance last', () => {
    const known = [place(100, 3), place(101, 1)];
    const distanceOf = (systemId: number) => (systemId === 3 ? null : systemId);
    expect(ids(pickStructures(sources({ known }), scope({ distanceOf })))).toEqual([101, 100]);
  });

  it('caps the list and counts what it left out', () => {
    const known = Array.from({ length: STRUCTURE_CHECK_LIMIT + 3 }, (_, i) => place(i + 1, 1));
    const result = pickStructures(sources({ known }), scope());
    expect(result.candidates).toHaveLength(STRUCTURE_CHECK_LIMIT);
    expect(result.skipped).toBe(3);
  });
});
