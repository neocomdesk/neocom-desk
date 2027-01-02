// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildStarMapModel } from '@/engine/starMap/model';
import { useMapSelection } from './useMapSelection';

const map = buildStarMapModel(
  {
    size: 1000,
    systems: [1, 0, 0, 20, 2, 500, 0, 30],
    constellations: {},
    regions: { 10: 'Near', 11: 'Far' },
    regionFactions: {},
  },
  [
    { id: 1, name: 'A', security: 0.9, regionId: 10 },
    { id: 2, name: 'B', security: 0.8, regionId: 11 },
  ],
  { 1: [2], 2: [1] }
);

it('opens the region an exit leads to, with that system selected', () => {
  const setParams = vi.fn();
  const { result } = renderHook(() =>
    useMapSelection(map, { system: null, region: 10 }, setParams)
  );
  const [exit] = result.current.shownMap!.exits!;
  expect(exit.name).toBe('B');
  result.current.select(exit.id);
  expect(setParams).toHaveBeenCalledWith({ system: 2, region: 11 });
});
