import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, type BuildPlanRecord } from '@/db';
import type { FitToBuildPlansResult } from '@/engine/import/fitToBuildPlans';
import { DEFAULT_ACTIVITY_FACILITY_DEFAULTS } from './facilityDefaults';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { buildGroupsFor, type BuildGroupsValue } from './buildGroups';
import {
  applyFitImport,
  fitBlueprintLookup,
  fitImportGroupName,
  fitImportPlans,
  previewFitImport,
  splitSkipped,
  type FitImportPreview,
} from './fitImport';

const BUZZARD_BP = 11194;
const BUZZARD = 11192;
const AMMO_BP = 1000;
const AMMO = 1001;

function bpEntry(
  blueprintTypeID: number,
  productTypeID: number,
  productName: string,
  perRun = 1
): BlueprintCatalogEntry {
  return {
    blueprintTypeID,
    blueprint: {
      name: `${productName} Blueprint`,
      time: 100,
      materials: [],
      products: [{ typeID: productTypeID, quantity: perRun }],
      skills: [],
      activity: 'manufacturing',
    },
    productTypeID,
    productName,
    productNameLower: productName.toLowerCase(),
  };
}

const ENTRIES = [
  bpEntry(BUZZARD_BP, BUZZARD, 'Buzzard'),
  bpEntry(AMMO_BP, AMMO, 'Scourge Fury Heavy Missile', 100),
];

const CATALOG: BlueprintCatalog = {
  entries: ENTRIES,
  byBlueprintTypeID: new Map(ENTRIES.map((e) => [e.blueprintTypeID, e])),
  byProductTypeID: new Map(ENTRIES.map((e) => [e.productTypeID as number, e])),
  typesById: {
    [BUZZARD]: { name: 'Buzzard', groupID: 830, volume: 19400 },
    [AMMO]: { name: 'Scourge Fury Heavy Missile', groupID: 654, volume: 0.03 },
    2000: { name: 'Sisters Core Probe Launcher', groupID: 481, volume: 5 },
  },
};

describe('fitBlueprintLookup', () => {
  const lookup = fitBlueprintLookup(CATALOG);

  it('resolves an item name to the blueprint that makes it', () => {
    expect(lookup('Buzzard')).toMatchObject({
      blueprintTypeID: BUZZARD_BP,
      productTypeID: BUZZARD,
      productName: 'Buzzard',
      unitsPerRun: 1,
    });
  });

  it('ignores case and surrounding space, as a pasted fit is not normalised', () => {
    expect(lookup('  buzzard  ')?.blueprintTypeID).toBe(BUZZARD_BP);
  });

  it('reads the batch size from the blueprint, not from the fit', () => {
    expect(lookup('Scourge Fury Heavy Missile')?.unitsPerRun).toBe(100);
  });

  it('returns null for an item nothing produces', () => {
    expect(lookup('Sisters Core Probe Launcher')).toBeNull();
  });

  it('returns null for a name that is not in the catalog', () => {
    expect(lookup('Nonexistent Module IX')).toBeNull();
  });
});

describe('previewFitImport', () => {
  it('parses and resolves a paste in one step', () => {
    const preview = previewFitImport(
      '[Buzzard, Max Hacker]\n\nScourge Fury Heavy Missile x150\nSisters Core Probe Launcher',
      CATALOG,
      []
    );
    expect(preview.hull?.productName).toBe('Buzzard');
    expect(preview.groupName).toBe('Max Hacker');
    expect(preview.items).toHaveLength(1);
    expect(preview.items[0]).toMatchObject({ runs: 2, spare: 50 });
    expect(preview.skipped.map((s) => s.name)).toEqual(['Sisters Core Probe Launcher']);
  });
});

describe('previewFitImport — lines it cannot read', () => {
  it('reports a list line whose quantity is unreadable', () => {
    const preview = previewFitImport('Buzzard 2\nBuzzard\t1.5', CATALOG, []);
    expect(preview.unreadable).toMatchObject([{ name: 'Buzzard\t1.5', lines: [2] }]);
  });

  it('reports an EFT body line that does not parse', () => {
    const preview = previewFitImport('[Buzzard, Scout]\n\n, Some Charge', CATALOG, []);
    expect(preview.unreadable).toEqual([{ name: ', Some Charge', lines: [3] }]);
  });

  it('lists a failed header with its line', () => {
    const preview = previewFitImport('[oops\nBuzzard', CATALOG, []);
    expect(preview.headerFailed).toBe(true);
    expect(preview.unreadable).toEqual([{ name: '[oops', lines: [1] }]);
  });
});

describe('previewFitImport — source lines', () => {
  it('gives every line of a list name', () => {
    const preview = previewFitImport('Damge x2\nBuzzard\nDamge', CATALOG, []);
    expect(preview.linesByName.get('damge')).toEqual([1, 3]);
  });

  it('gives every line of an EFT name', () => {
    const preview = previewFitImport('[Buzzard, Scout]\n\nDamge\nDamge', CATALOG, []);
    expect(preview.linesByName.get('damge')).toEqual([3, 4]);
  });
});

describe('previewFitImport — EFT hull line', () => {
  it('gives the header line of the hull name', () => {
    const preview = previewFitImport('[Buzzrd, Scout]', CATALOG, []);
    expect(preview.linesByName.get('buzzrd')).toEqual([1]);
  });
});

describe('splitSkipped', () => {
  const skipped = [
    { name: 'Tritanium', quantity: 1 },
    { name: 'Damge Controll', quantity: 1 },
  ];

  it('separates names the market does not know', () => {
    const split = splitSkipped(skipped, CATALOG, new Map([['tritanium', {}]]));
    expect(split.noBlueprint.map((s) => s.name)).toEqual(['Tritanium']);
    expect(split.unknown.map((s) => s.name)).toEqual(['Damge Controll']);
  });

  it('gives no reason while the market names are unavailable', () => {
    expect(splitSkipped(skipped, CATALOG, null)).toEqual({
      unknown: [],
      noBlueprint: [],
      unsorted: skipped,
    });
  });
});

describe('fitImportPlans', () => {
  const preview = previewFitImport(
    '[Buzzard, Max Hacker]\n\nScourge Fury Heavy Missile x150',
    CATALOG,
    []
  );

  function build(assumedMe = 2, assumedTe = 4) {
    return fitImportPlans(preview, {
      characterId: 1,
      catalog: CATALOG,
      ownedBlueprints: [],
      defaultsFrom: null,
      facilityDefaults: DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
      assumedMe,
      assumedTe,
      buildGroupId: 'g1',
    });
  }

  it('creates one plan per buildable item, hull first', () => {
    const plans = build();
    expect(plans.map((p) => p.name)).toEqual(['Buzzard', 'Scourge Fury Heavy Missile']);
  });

  it('puts every plan in the group', () => {
    expect(build().every((p) => p.buildGroupId === 'g1')).toBe(true);
  });

  it('stamps the hull newer than every other member', () => {
    const plans = build();
    const hull = plans[0];
    expect(plans.slice(1).every((p) => p.updatedAt < hull.updatedAt)).toBe(true);
  });

  it('carries the runs the fit implies', () => {
    expect(build().find((p) => p.name === 'Scourge Fury Heavy Missile')?.runs).toBe(2);
  });

  it('seeds ME from the assumed-ME preference rather than 0', () => {
    expect(build(2).every((p) => p.me === 2)).toBe(true);
    expect(build(0).every((p) => p.me === 0)).toBe(true);
  });

  it('seeds TE from the assumed-TE preference rather than 0 (#634)', () => {
    expect(build(2, 4).every((p) => p.te === 4)).toBe(true);
    expect(build(2, 0).every((p) => p.te === 0)).toBe(true);
  });

  it('skips a candidate whose blueprint has left the catalog', () => {
    const plans = fitImportPlans(
      { ...preview, hull: { ...preview.hull!, blueprintTypeID: 999999 } },
      {
        characterId: 1,
        catalog: CATALOG,
        ownedBlueprints: [],
        defaultsFrom: null,
        facilityDefaults: DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
        assumedMe: 0,
        assumedTe: 0,
        buildGroupId: 'g1',
      }
    );
    expect(plans.map((p) => p.name)).toEqual(['Scourge Fury Heavy Missile']);
  });
});

describe('fitImportGroupName', () => {
  const labels = {
    withHull: (fit: string, ship: string) => `${fit} — ${ship}`,
    untitled: 'New group',
  };
  const base = { hull: null, items: [], skipped: [], excludedCharges: [], headerFailed: false };
  const hull = {
    blueprintTypeID: 1,
    productTypeID: 2,
    productName: 'Buzzard',
    quantity: 1,
    runs: 1,
    spare: 0,
  };

  it('names the group after both header names when it has both', () => {
    const preview: FitToBuildPlansResult = { ...base, hull, groupName: 'Max Hacker' };
    expect(fitImportGroupName(preview, labels)).toBe('Max Hacker — Buzzard');
  });

  it('falls back to the hull alone after a bare [Ship] header', () => {
    const preview: FitToBuildPlansResult = { ...base, hull, groupName: null };
    expect(fitImportGroupName(preview, labels)).toBe('Buzzard');
  });

  it('falls back to the fit name alone when the hull has no blueprint', () => {
    const preview: FitToBuildPlansResult = { ...base, groupName: 'Max Hacker' };
    expect(fitImportGroupName(preview, labels)).toBe('Max Hacker');
  });

  it('falls back to the generic name when the header could not be read', () => {
    const preview: FitToBuildPlansResult = { ...base, groupName: null, headerFailed: true };
    expect(fitImportGroupName(preview, labels)).toBe('New group');
  });
});

describe('applyFitImport', () => {
  const preview = previewFitImport(
    '[Buzzard, Max Hacker]\n\nScourge Fury Heavy Missile x150',
    CATALOG,
    []
  );

  function context(overrides: { buildGroups?: BuildGroupsValue } = {}) {
    return {
      characterId: 1,
      catalog: CATALOG,
      ownedBlueprints: [],
      defaultsFrom: null,
      facilityDefaults: DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
      assumedMe: 2,
      assumedTe: 4,
      buildGroups: overrides.buildGroups ?? {},
      setBuildGroups: vi.fn<(value: BuildGroupsValue) => Promise<void>>(() => Promise.resolve()),
      groupName: 'Max Hacker (Buzzard)',
    };
  }

  beforeEach(async () => {
    await db.buildPlans.clear();
  });

  it('writes the group before the plans, and returns the new group id', async () => {
    const calls: string[] = [];
    const ctx = context();
    ctx.setBuildGroups.mockImplementation(async () => {
      calls.push('group');
    });
    const originalBulkAdd = db.buildPlans.bulkAdd.bind(db.buildPlans);
    const bulkAdd = vi.spyOn(db.buildPlans, 'bulkAdd').mockImplementation(((
      items: readonly BuildPlanRecord[]
    ) => {
      calls.push('plans');
      return originalBulkAdd(items);
    }) as typeof db.buildPlans.bulkAdd);

    const result = await applyFitImport(preview, ctx);

    expect(result).not.toBeNull();
    expect(calls).toEqual(['group', 'plans']);
    bulkAdd.mockRestore();
  });

  it('adds the group under the given name and character', async () => {
    const ctx = context();
    await applyFitImport(preview, ctx);
    const [value] = ctx.setBuildGroups.mock.calls[0];
    expect(buildGroupsFor(value, 1).map((g) => g.name)).toEqual(['Max Hacker (Buzzard)']);
  });

  it('persists every plan tagged with the new group id', async () => {
    const ctx = context();
    const result = await applyFitImport(preview, ctx);
    const stored = await db.buildPlans.toArray();
    expect(stored).toHaveLength(2);
    expect(stored.every((p) => p.buildGroupId === result?.groupId)).toBe(true);
  });

  it('writes nothing and returns null when the preview resolves to no buildable plans', async () => {
    const emptyPreview: FitImportPreview = {
      unreadable: [],
      linesByName: new Map(),
      copyTiers: new Map(),
      hull: null,
      items: [],
      skipped: [{ name: 'Sisters Core Probe Launcher', quantity: 1 }],
      excludedCharges: [],
      groupName: 'Empty Fit',
      headerFailed: false,
    };
    const ctx = context();
    const result = await applyFitImport(emptyPreview, ctx);
    expect(result).toBeNull();
    expect(ctx.setBuildGroups).not.toHaveBeenCalled();
    expect(await db.buildPlans.count()).toBe(0);
  });

  it('mints a fresh group id on every call, even for the same preview', async () => {
    const first = await applyFitImport(preview, context());
    const second = await applyFitImport(preview, context());
    expect(first?.groupId).not.toBe(second?.groupId);
  });
});

describe('previewFitImport with a plain list', () => {
  it('plans each item and blueprint, one run per copy not held, with no ship header', () => {
    const preview = previewFitImport(
      ['Buzzard Blueprint\t5', 'Scourge Fury Heavy Missile\t250', 'Nonsense\t1'].join('\n'),
      CATALOG,
      []
    );
    expect(preview.headerFailed).toBe(false);
    expect(preview.hull).toBeNull();
    expect(preview.items.map((c) => [c.productName, c.runs])).toEqual([
      ['Buzzard', 5],
      ['Scourge Fury Heavy Missile', 3],
    ]);
    expect(preview.skipped.map((s) => s.name)).toEqual(['Nonsense']);
  });

  const inventoryRow = (name: string) => `${name}\t\tFrigate Blueprint\t\t\t0.01 m3\t`;
  const owned = (item_id: number, type_id: number, runs: number, material_efficiency = 0) => ({
    item_id,
    type_id,
    location_id: 1,
    location_flag: 'Hangar',
    quantity: runs === -1 ? -1 : -2,
    material_efficiency,
    time_efficiency: 0,
    runs,
  });
  const runsOf = (rows: string[], ownedBlueprints: ReturnType<typeof owned>[] = []) =>
    previewFitImport(rows.join('\n'), CATALOG, ownedBlueprints).items.map((c) => [
      c.productName,
      c.runs,
      c.quantity,
    ]);

  it('adds up a blueprint pasted on several inventory lines', () => {
    const rows = Array.from({ length: 19 }, () => inventoryRow('Buzzard Blueprint'));
    expect(runsOf([...rows, inventoryRow('Scourge Fury Heavy Missile Blueprint')])).toEqual([
      ['Buzzard', 19, 19],
      ['Scourge Fury Heavy Missile', 1, 100],
    ]);
  });

  it('adds up the runs left on the copies held, and one run for each copy not held', () => {
    const rows = Array.from({ length: 3 }, () => inventoryRow('Buzzard Blueprint'));
    expect(runsOf(rows, [owned(1, BUZZARD_BP, 10), owned(2, BUZZARD_BP, 4)])).toEqual([
      ['Buzzard', 15, 15],
    ]);
  });

  it('counts whole batches for a blueprint that makes many units a run', () => {
    const rows = Array.from({ length: 2 }, () =>
      inventoryRow('Scourge Fury Heavy Missile Blueprint')
    );
    expect(runsOf(rows, [owned(1, AMMO_BP, 5), owned(2, AMMO_BP, 5)])).toEqual([
      ['Scourge Fury Heavy Missile', 10, 1000],
    ]);
  });

  it('takes the lowest ME copies when more are held than pasted, and one run for an original', () => {
    const row = [inventoryRow('Buzzard Blueprint')];
    expect(runsOf(row, [owned(1, BUZZARD_BP, 10, 4), owned(2, BUZZARD_BP, 3, 0)])).toEqual([
      ['Buzzard', 3, 3],
    ]);
    expect(runsOf(row, [owned(1, BUZZARD_BP, -1)])).toEqual([['Buzzard', 1, 1]]);
  });

  it('plans at the lowest ME of the copies pasted, so the materials never come up short', () => {
    const ownedBlueprints = [
      owned(1, BUZZARD_BP, -1, 10),
      owned(2, BUZZARD_BP, 5, 0),
      owned(3, BUZZARD_BP, 4, 10),
    ];
    const pasted = previewFitImport(
      'Buzzard Blueprint\nBuzzard Blueprint',
      CATALOG,
      ownedBlueprints
    );
    const [plan] = fitImportPlans(pasted, {
      characterId: 1,
      catalog: CATALOG,
      ownedBlueprints,
      defaultsFrom: null,
      facilityDefaults: DEFAULT_ACTIVITY_FACILITY_DEFAULTS,
      assumedMe: 2,
      assumedTe: 4,
      buildGroupId: 'g1',
    });
    expect(plan).toMatchObject({ runs: 9, me: 0 });
  });
});
