import { describe, expect, it, vi } from 'vitest';
import { ZARZAKH_SYSTEM_ID } from '@/engine/route/jumpRoute';

vi.mock('@/sde/jumpGraph', () => ({
  loadJumpGraph: async () =>
    new Map([
      [1, [ZARZAKH_SYSTEM_ID]],
      [ZARZAKH_SYSTEM_ID, [1, 2]],
      [2, [ZARZAKH_SYSTEM_ID]],
    ]),
}));

const { loadHubJumps } = await import('./hubJumps');

describe('loadHubJumps', () => {
  it('counts buy-order range through Zarzakh, as gate distance rather than a flown route', async () => {
    expect((await loadHubJumps(1))?.get(2)).toBe(2);
  });
});
