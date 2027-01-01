import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { db } from '@/db';
import { writeCached } from '@/esi/cache';
import type { CharacterAsset } from '@/esi/endpoints';
import { buildPaletteAssets, loadPaletteAssets, type PaletteAsset } from './assetsProvider';

vi.mock('@/features/character/typeNames', () => ({
  readCachedTypeNames: vi.fn(
    async (ids: readonly number[]) =>
      new Map(
        ids
          .map((id) => [id, TYPE_NAMES[id]] as const)
          .filter((entry): entry is readonly [number, string] => entry[1] !== undefined)
      )
  ),
}));

const TYPE_NAMES: Record<number, string> = { 34: 'Tritanium', 587: 'Rifter' };
const ASSETS_SCOPE = 'esi-assets.read_assets.v1';

function asset(item_id: number, type_id: number, quantity: number): CharacterAsset {
  return { item_id, type_id, quantity, location_id: 60003760 } as CharacterAsset;
}

describe('buildPaletteAssets', () => {
  it('merges every Character’s stacks into one row per type, summing quantities', () => {
    const rows = buildPaletteAssets(
      [
        { characterId: 1, name: 'Main', assets: [asset(1, 34, 100), asset(2, 34, 50)] },
        { characterId: 2, name: 'Alt', assets: [asset(3, 34, 7), asset(4, 587, 1)] },
      ],
      new Map([
        [34, 'Tritanium'],
        [587, 'Rifter'],
      ])
    );
    expect(rows).toEqual<PaletteAsset[]>([
      {
        typeId: 34,
        name: 'Tritanium',
        quantity: 157,
        holders: [
          { characterId: 1, characterName: 'Main', quantity: 150 },
          { characterId: 2, characterName: 'Alt', quantity: 7 },
        ],
      },
      {
        typeId: 587,
        name: 'Rifter',
        quantity: 1,
        holders: [{ characterId: 2, characterName: 'Alt', quantity: 1 }],
      },
    ]);
  });

  it('keeps a type whose name is not cached, so the item catalogue can name it', () => {
    const rows = buildPaletteAssets(
      [{ characterId: 1, name: 'Main', assets: [asset(1, 99999, 1)] }],
      new Map()
    );
    expect(rows).toMatchObject([{ typeId: 99999, name: '', quantity: 1 }]);
  });
});

describe('loadPaletteAssets', () => {
  const fetchSpy = vi.fn();

  beforeEach(async () => {
    vi.stubGlobal('fetch', fetchSpy);
    fetchSpy.mockReset();
    await Promise.all([db.characters.clear(), db.tokens.clear(), db.esiCache.clear()]);
    await db.characters.bulkPut([
      { characterId: 1, name: 'Main', ownerHash: 'a', addedAt: 1 },
      { characterId: 2, name: 'Alt', ownerHash: 'b', addedAt: 2 },
    ] as never);
    await writeCached(1, 'assets', [asset(1, 34, 100)], Date.now());
    await writeCached(2, 'assets', [asset(2, 587, 1)], 0);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  async function grant(characterId: number, scopes: string[]) {
    await db.tokens.put({
      characterId,
      accessToken: 'x',
      refreshToken: 'y',
      expiresAt: Date.now() + 60_000,
      scopes,
    });
  }

  it('reads only Characters that granted the assets scope, from cache alone', async () => {
    await grant(1, [ASSETS_SCOPE]);
    await grant(2, ['esi-skills.read_skills.v1']);
    const { assets: rows } = await loadPaletteAssets();
    expect(rows.map((r) => r.name)).toEqual(['Tritanium']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('uses a lapsed cached list without refreshing it', async () => {
    await grant(1, [ASSETS_SCOPE]);
    await grant(2, [ASSETS_SCOPE]);
    const { assets: rows } = await loadPaletteAssets();
    expect(rows.map((r) => r.name).sort()).toEqual(['Rifter', 'Tritanium']);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('names every Character without a grant or a cached list as missing', async () => {
    await grant(1, [ASSETS_SCOPE]);
    await grant(2, ['esi-skills.read_skills.v1']);
    expect((await loadPaletteAssets()).scope).toEqual({ total: 2, missing: ['Alt'] });
    await db.esiCache.clear();
    expect((await loadPaletteAssets()).scope).toEqual({ total: 2, missing: ['Main', 'Alt'] });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('is empty when no Character granted the scope', async () => {
    await grant(1, []);
    expect(await loadPaletteAssets()).toEqual({
      assets: [],
      scope: { total: 2, missing: ['Main', 'Alt'] },
    });
  });
});
