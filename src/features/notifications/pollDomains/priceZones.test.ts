import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { priceZoneDomain } from './priceZones';

const mocks = vi.hoisted(() => ({ items: vi.fn(), withAssets: vi.fn() }));

vi.mock('@/features/market/priceZonesData', () => ({ loadPriceZoneItems: mocks.items }));
vi.mock('@/app/characterIdsWithScopes', () => ({ characterIdsWithScopes: mocks.withAssets }));

const pinned = { typeId: 34, name: 'Tritanium', pinned: true, held: 0, reading: null };

describe('price zone poll domain', () => {
  beforeEach(() => {
    useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
    mocks.items.mockReset().mockResolvedValue({ items: [pinned], assetsRead: true });
    mocks.withAssets.mockReset().mockResolvedValue([]);
  });

  it('reads only the active Character', async () => {
    expect(await priceZoneDomain.load(2)).toBeNull();
    expect(mocks.items).not.toHaveBeenCalled();
  });

  it('skips the pass, rather than failing the poll, when the read throws', async () => {
    mocks.items.mockRejectedValue(new Error('down'));
    expect(await priceZoneDomain.load(1)).toBeNull();
  });

  it('keeps the last reading when held assets could not be read', async () => {
    mocks.items.mockResolvedValue({ items: [pinned], assetsRead: false });
    mocks.withAssets.mockResolvedValue([1]);
    expect(await priceZoneDomain.load(1)).toBeNull();
  });

  it('still watches the Quickbar of a Character with no assets access', async () => {
    mocks.items.mockResolvedValue({ items: [pinned], assetsRead: false });
    expect(await priceZoneDomain.load(1)).toMatchObject([{ typeId: 34, owned: false }]);
  });
});
