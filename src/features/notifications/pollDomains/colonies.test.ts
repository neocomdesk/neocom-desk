import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loadCharacterPlanets: vi.fn(),
  loadAllColonyDetails: vi.fn(async () => new Map()),
}));

vi.mock('@/features/pi/data', () => mocks);

import { colonyDomain } from './colonies';

const PLANET = { planet_id: 1, last_update: '2026-08-30T00:00:00Z' };

function listRead(ageMs: number, fromCache: boolean) {
  mocks.loadCharacterPlanets.mockResolvedValue({
    cached: { data: [PLANET], fetchedAt: new Date(Date.now() - ageMs), fromCache },
    needsReauth: false,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe('colony poll', () => {
  it('passes the change times when the list was just read', async () => {
    listRead(0, false);
    await colonyDomain.load(7);
    expect(mocks.loadAllColonyDetails).toHaveBeenCalledWith(
      7,
      [1],
      new Map([[1, PLANET.last_update]])
    );
  });

  it.each([
    ['the list read failed', 0, true],
    ['an old list was served', 11 * 60_000, false],
  ])('passes none when %s', async (_name, ageMs, fromCache) => {
    listRead(ageMs, fromCache);
    await colonyDomain.load(7);
    expect(mocks.loadAllColonyDetails).toHaveBeenCalledWith(7, [1], undefined);
  });
});
