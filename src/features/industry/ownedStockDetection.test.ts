import { describe, expect, it, vi } from 'vitest';
import type { OwnedStockPlacement } from '@/engine/industry/ownedStock';

const loadAllCharactersAssets = vi.fn();
vi.mock('@/features/assets/assets', () => ({
  loadAllCharactersAssets: () => loadAllCharactersAssets(),
}));

const loadAllCharactersIndustryJobs = vi.fn();
vi.mock('./jobs', () => ({
  loadAllCharactersIndustryJobs: (notBefore: unknown) => loadAllCharactersIndustryJobs(notBefore),
}));
vi.mock('./blueprintCatalog', () => ({
  loadBlueprintCatalog: async () => ({
    byBlueprintTypeID: new Map([[681, { blueprint: { products: [{ typeID: 34, quantity: 4 }] } }]]),
  }),
}));

const { loadOwnedStockSnapshot, stockLocationLabel } = await import('./ownedStockDetection');

const ASSET = {
  item_id: 1,
  type_id: 34,
  quantity: 10,
  location_id: 60003760,
  location_type: 'station' as const,
  location_flag: 'Hangar',
  is_singleton: false,
};

const t = (key: string, opts?: Record<string, unknown>) =>
  `${key}:${opts ? Object.values(opts).join(',') : ''}`;

function placement(overrides: Partial<OwnedStockPlacement> = {}): OwnedStockPlacement {
  return {
    characterId: 91,
    locationId: 60003760,
    locationType: 'station',
    quantity: 5,
    ...overrides,
  };
}

describe('loadOwnedStockSnapshot', () => {
  it('turns every readable Character into an engine source, keeping its name', async () => {
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        { characterId: 91, name: 'Main Pilot', assets: [ASSET], truncated: false },
        { characterId: 92, name: 'Alt Pilot', assets: [], truncated: false },
      ],
      skipped: [],
    });

    const snapshot = await loadOwnedStockSnapshot();

    expect(snapshot.sources).toEqual([
      { characterId: 91, assets: [ASSET] },
      { characterId: 92, assets: [] },
    ]);
    expect(snapshot.characterNames.get(92)).toBe('Alt Pilot');
    expect(snapshot.incompleteCharacters).toEqual([]);
  });

  it('names both truncated and skipped Characters as incomplete, in one sorted list', async () => {
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        { characterId: 91, name: 'Zara Pilot', assets: [ASSET], truncated: true },
        { characterId: 92, name: 'Whole Pilot', assets: [ASSET], truncated: false },
      ],
      skipped: [{ characterId: 93, name: 'No Scope Pilot' }],
    });

    const snapshot = await loadOwnedStockSnapshot();

    expect(snapshot.incompleteCharacters).toEqual(['No Scope Pilot', 'Zara Pilot']);
    expect(snapshot.sources).toHaveLength(2);
  });
});

describe('loadOwnedStockSnapshot pending output', () => {
  const assetsAt = new Date('2026-01-01T12:00:00Z');
  const job = {
    job_id: 1,
    activity_id: 1,
    blueprint_type_id: 681,
    product_type_id: 34,
    runs: 3,
    status: 'active',
    start_date: '2026-01-01T10:00:00Z',
    end_date: '2026-01-02T10:00:00Z',
    output_location_id: 60003760,
    facility_id: 60003760,
  };

  async function pendingFrom(jobsFetchedAt: Date) {
    loadAllCharactersAssets.mockResolvedValue({
      entries: [
        { characterId: 91, name: 'Pilot', assets: [], truncated: false, fetchedAt: assetsAt },
      ],
      skipped: [],
    });
    loadAllCharactersIndustryJobs.mockResolvedValue({
      entries: [{ characterId: 91, result: { cached: { data: [job], fetchedAt: jobsFetchedAt } } }],
      skipped: [],
    });
    return (await loadOwnedStockSnapshot()).pendingOutput;
  }

  it('counts a jobs read at least as new as the assets read', async () => {
    expect(await pendingFrom(assetsAt)).toEqual([
      expect.objectContaining({ characterId: 91, productTypeId: 34, runs: 3, unitsPerRun: 4 }),
    ]);
    expect(loadAllCharactersIndustryJobs).toHaveBeenLastCalledWith(
      new Map([[91, assetsAt.getTime()]])
    );
  });

  it('counts nothing from a jobs read older than the assets read', async () => {
    expect(await pendingFrom(new Date(assetsAt.getTime() - 1))).toEqual([]);
  });
});

describe('stockLocationLabel', () => {
  it('prefers a resolved name', () => {
    expect(stockLocationLabel(placement(), new Map([[60003760, 'Jita IV - Moon 4']]), t)).toBe(
      'Jita IV - Moon 4'
    );
  });

  it('falls back to the id-based station label', () => {
    expect(stockLocationLabel(placement(), new Map(), t)).toBe('assets.stationLabel:60003760');
  });

  it('falls back to the id-based structure label for an unresolvable structure', () => {
    expect(
      stockLocationLabel(
        placement({ locationType: 'other', locationId: 1035466617946 }),
        new Map(),
        t
      )
    ).toBe('assets.structureLabel:1035466617946');
  });

  it('labels a parent ESI never returned a row for as a structure', () => {
    expect(
      stockLocationLabel(
        placement({ locationType: 'item', locationId: 1035466617946 }),
        new Map(),
        t
      )
    ).toBe('assets.structureLabel:1035466617946');
  });

  it('labels stock in space by system, named when it resolves', () => {
    const inSpace = placement({ locationType: 'solar_system', locationId: 30000142 });
    expect(stockLocationLabel(inSpace, new Map([[30000142, 'Jita']]), t)).toBe(
      'assets.inSpaceNamedLabel:Jita'
    );
    expect(stockLocationLabel(inSpace, new Map(), t)).toBe('assets.inSpaceLabel:30000142');
  });
});
