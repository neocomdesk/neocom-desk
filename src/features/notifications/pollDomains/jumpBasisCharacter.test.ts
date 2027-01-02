import { describe, expect, it, vi } from 'vitest';
import { incursionDomain } from './incursions';
import { skyhookNearbyDomain } from './skyhooksNearby';

const basis = vi.hoisted(() => vi.fn(async () => ({ rules: {}, network: {} })));
vi.mock('@/features/route/currentSystem', () => ({
  loadCurrentSystemId: async () => 30000001,
}));
vi.mock('@/features/route/jumpBasis', () => ({ loadJumpBasis: basis }));
vi.mock('@/features/route/localRoute', () => ({
  localJumpDistances: async () => ({ kind: 'known', jumps: new Map() }),
}));
vi.mock('@/features/travel/incursionsData', () => ({
  loadConstellationNames: vi.fn(),
  loadIncursions: async () => ({ entries: [{ state: 'established' }] }),
}));
vi.mock('@/features/overview/widgets/data/sovRaidsLoader', () => ({
  loadRaidableList: async () => ({
    data: {
      skyhooks: [
        {
          solar_system_id: 30000002,
          planet_id: 1,
          theft_vulnerability: { start: '2027-01-01T00:00:00Z', end: '2027-01-01T01:00:00Z' },
        },
      ],
    },
  }),
}));
vi.mock('./shared', () => ({
  currentThresholds: async () => ({ incursionNearbyJumps: 5, skyhookRaidableNearbyJumps: 5 }),
}));

describe('the nearby pollers', () => {
  it.each([
    ['incursions', incursionDomain],
    ['skyhooks', skyhookNearbyDomain],
  ])('judges Ansiblex access as the Character polled (%s)', async (_name, domain) => {
    basis.mockClear();
    await domain.load(91);
    expect(basis).toHaveBeenCalledWith(91);
  });
});
