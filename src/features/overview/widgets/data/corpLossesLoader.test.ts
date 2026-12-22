import { beforeEach, describe, expect, it, vi } from 'vitest';

const resolveCorpReadAccess = vi.fn();
const readDetectedLosses = vi.fn();
const verifySrpOfficer = vi.fn();
vi.mock('@/features/corp/corpReadAccess', () => ({
  resolveCorpReadAccess: (...a: unknown[]) => resolveCorpReadAccess(...a),
}));
vi.mock('@/features/corp/srpClient', () => ({
  verifySrpOfficer: (...a: unknown[]) => verifySrpOfficer(...a),
}));
vi.mock('@/features/corp/srpOfficerClient', () => ({
  readDetectedLosses: (...a: unknown[]) => readDetectedLosses(...a),
  readSrpClaims: vi.fn(),
}));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () => new Map([[587, 'Rifter']]),
}));
vi.mock('@/features/character/names', () => ({
  resolveNames: async (ids: number[]) => new Map(ids.map((id) => [id, `Pilot ${id}`])),
}));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[30000142, { name: 'Jita' }]]),
}));

import { loadCorpLosses } from './corpFeedLoaders';

const CORP = 98000001;
const row = (killmailId: number, victimCharacterId: number | null) => ({
  killmailId,
  hash: `h${killmailId}`,
  victimCharacterId,
  hullTypeId: 587,
  solarSystemId: 30000142,
  killedAt: 1,
  value: 5,
});

beforeEach(() => {
  vi.clearAllMocks();
  resolveCorpReadAccess.mockResolvedValue({ corporationId: CORP, can: () => true });
  readDetectedLosses.mockResolvedValue({ losses: [], capped: false });
  verifySrpOfficer.mockResolvedValue({ canManage: true, srpEnabled: false });
});

describe('loadCorpLosses', () => {
  it('reads the detected losses for the pilot corporation and names pilots, hulls and systems', async () => {
    readDetectedLosses.mockResolvedValue({
      losses: [row(1, 9001), row(2, null)],
      capped: false,
    });
    const feed = await loadCorpLosses(7);
    expect(readDetectedLosses).toHaveBeenCalledWith(7, CORP);
    expect(feed.readable).toBe(true);
    expect(feed.losses).toHaveLength(2);
    expect(feed.pilotNames.get(9001)).toBe('Pilot 9001');
    expect(feed.typeNames.get(587)).toBe('Rifter');
    expect(feed.systemNames.get(30000142)).toBe('Jita');
  });

  it('returns an empty readable feed when nothing was detected', async () => {
    const feed = await loadCorpLosses(7);
    expect(feed).toMatchObject({ readable: true, losses: [] });
  });

  it('is unreadable, and reads nothing, when the live check says the Character is no officer', async () => {
    verifySrpOfficer.mockResolvedValue({ canManage: false, srpEnabled: true });
    expect((await loadCorpLosses(1)).readable).toBe(false);
    expect(readDetectedLosses).not.toHaveBeenCalled();
  });

  it('lets a failed read throw so the widget shows Retry', async () => {
    readDetectedLosses.mockRejectedValue(new Error('permission-denied'));
    await expect(loadCorpLosses(1)).rejects.toThrow();
  });
});
