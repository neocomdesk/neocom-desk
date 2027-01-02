import { beforeEach, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { db } from '@/db';
import type { StructureScope } from '@/engine/market/structureCandidates';
import { useAddedStructures } from './addedStructures';
import type { StructureBook } from './structureBooks';
import { useStructureOrders } from './useStructureOrders';

const loadBook = vi.hoisted(() => vi.fn());
const forget = vi.hoisted(() => vi.fn(async () => undefined));
const summary = vi.hoisted(() => vi.fn(async () => null));
vi.mock('./structureBooks', () => ({
  loadStructureBook: loadBook,
  forgetStructureRefusals: forget,
}));
vi.mock('@/app/useGrantedScopes', () => ({ useEndpointsGranted: () => true }));
vi.mock('@/features/character/structures', () => ({
  listCachedStructurePlaces: async () => [],
  loadStructureSummary: summary,
}));
vi.mock('@/sde/loadMarketSde', () => ({
  loadMarketStructures: async () => [{ id: 1_030_000_000_001, name: 'Keep', systemId: 5 }],
}));

const KEEP = 1_030_000_000_001;
const OTHER = 1_030_000_000_002;
const scope: StructureScope = {
  regionId: null,
  allowedSystems: null,
  systemRegions: new Map(),
  distanceOf: () => null,
};
const book = (structureId: number): StructureBook => ({
  status: 'ok',
  truncated: false,
  fetchedAt: 1,
  orders: [34, 35].map((type_id) => ({
    duration: 90,
    is_buy_order: false,
    issued: '2026-09-01T00:00:00Z',
    location_id: structureId,
    min_volume: 1,
    order_id: structureId + type_id,
    price: type_id,
    range: 'region',
    type_id,
    volume_remain: 1,
    volume_total: 1,
  })),
});

const mount = () =>
  renderHook(
    (props: { characterId: number; typeId: number }) =>
      useStructureOrders({ ...props, enabled: true, waiting: false, scope, refreshTick: 0 }),
    { initialProps: { characterId: 7, typeId: 34 } }
  );

beforeEach(async () => {
  loadBook.mockReset().mockImplementation(async (_: number, id: number) => book(id));
  forget.mockClear();
  summary.mockClear();
  await db.stationPins.clear();
  await useAddedStructures.getState().setValue([]);
});

it('shows the new item at once after an item switch, and nothing from another Character', async () => {
  const { result, rerender } = mount();
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(result.current.found?.orders.map((o) => o.type_id)).toEqual([34]);

  loadBook.mockImplementation(() => new Promise(() => undefined));
  rerender({ characterId: 7, typeId: 35 });
  expect(result.current.status).toBe('ready');
  expect(result.current.found?.orders.map((o) => o.type_id)).toEqual([35]);

  rerender({ characterId: 8, typeId: 35 });
  expect(result.current.status).toBe('checking');
  expect(result.current.found).toBeNull();
});

it('keeps the list while an added structure loads, and marks it removable until removed', async () => {
  const { result } = mount();
  await waitFor(() => expect(result.current.status).toBe('ready'));

  const place = (id: number) => ({ id, name: `S${id}`, systemId: 5 });
  await act(() => useAddedStructures.getState().setValue([place(KEEP)]));
  expect(result.current.checked.map(({ id, added }) => [id, added])).toEqual([[KEEP, true]]);

  await act(() => useAddedStructures.getState().setValue([place(OTHER)]));
  expect(result.current.checked.find(({ id }) => id === KEEP)?.added).toBe(false);
  await waitFor(() => expect(result.current.checked).toHaveLength(2));
});

it('checks again after forgetting refusals', async () => {
  loadBook.mockResolvedValue({ status: 'refused' });
  const { result } = mount();
  await waitFor(() => expect(result.current.checked[0]?.result).toBe('refused'));
  loadBook.mockImplementation(async (_: number, id: number) => book(id));
  act(() => result.current.recheck());
  await waitFor(() => expect(result.current.checked[0]?.result).toBe('ok'));
  expect(forget).toHaveBeenCalledWith(7, [KEEP]);
});

it('looks up pinned structures so they can be checked', async () => {
  await db.stationPins.put({
    id: 'p',
    characterId: 7,
    locationId: OTHER,
    scope: 'character',
    updatedAt: 1,
  });
  const { result } = mount();
  await waitFor(() => expect(result.current.status).toBe('ready'));
  expect(summary).toHaveBeenCalledWith(7, OTHER);
});
