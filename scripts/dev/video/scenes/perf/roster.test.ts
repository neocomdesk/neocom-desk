import { describe, expect, it } from 'vitest';
import { PERF_ASSETS_PER_PILOT, perfAssets, perfPilots } from './roster';

describe('perf roster', () => {
  it('makes unique pilots with unique assets', () => {
    const pilots = perfPilots(50);
    expect(new Set(pilots.map((pilot) => pilot.id)).size).toBe(50);
    expect(new Set(pilots.map((pilot) => pilot.name)).size).toBe(50);
    const ids = pilots.slice(0, 4).flatMap((pilot) => perfAssets(pilot).map((row) => row.item_id));
    expect(new Set(ids).size).toBe(4 * PERF_ASSETS_PER_PILOT);
  });
});
