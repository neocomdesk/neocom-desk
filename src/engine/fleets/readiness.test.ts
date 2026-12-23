import { describe, expect, it } from 'vitest';
import type { Fitting } from '@/engine/fittings/types';
import { matchReadiness, shoppingList, type ReadinessAsset } from './readiness';

const HULL = 1;
const LAUNCHER = 2;
const MISSILE = 3;
const DRONE = 4;
const PASTE = 5;
const HERE = 60_000_001;
const THERE = 60_000_002;

const fit = (launchers: number, over: Partial<Fitting> = {}): Fitting => ({
  name: 'Fit',
  shipTypeId: HULL,
  modules: Array.from({ length: launchers }, (_, slotIndex) => ({
    typeId: LAUNCHER,
    slot: 'high' as const,
    slotIndex,
    state: 'active' as const,
    chargeTypeId: MISSILE,
  })),
  drones: [],
  cargo: [],
  ...over,
});

let nextId = 100;
const asset = (
  type_id: number,
  location_id: number,
  location_flag = 'Hangar',
  over: Partial<ReadinessAsset> = {}
): ReadinessAsset => ({
  item_id: nextId++,
  type_id,
  quantity: 1,
  location_id,
  location_type: location_id >= 60_000_000 ? 'station' : 'item',
  location_flag,
  is_singleton: false,
  ...over,
});
const hull = (place = HERE) => asset(HULL, place, 'Hangar', { is_singleton: true });
const loaded = (ship: ReadinessAsset, slots: number, charged = slots) =>
  Array.from({ length: slots }, (_, i) => [
    asset(LAUNCHER, ship.item_id, `HiSlot${i}`, { is_singleton: true }),
    ...(i < charged ? [asset(MISSILE, ship.item_id, `HiSlot${i}`, { quantity: 20 })] : []),
  ]).flat();

describe('matchReadiness', () => {
  it('is ready on an exact match with extra items aboard', () => {
    const ship = hull();
    const assets = [ship, ...loaded(ship, 2), asset(PASTE, ship.item_id, 'Cargo')];
    const result = matchReadiness(fit(2), assets);
    expect(result.ready).toBe(true);
    expect(result.ship?.placeId).toBe(HERE);
  });

  it('counts a missing module, and a module in cargo only as aboard', () => {
    const ship = hull();
    const assets = [ship, ...loaded(ship, 1), asset(LAUNCHER, ship.item_id, 'Cargo')];
    const result = matchReadiness(fit(2), assets);
    expect(result.ready).toBe(false);
    expect(result.ship?.missing.get(LAUNCHER)).toBeUndefined();
    expect(result.ship?.aboard.get(LAUNCHER)).toBe(1);
    expect(result.ship?.missing.get(MISSILE)).toBe(1);
  });

  it('never pools parts across two hulls', () => {
    const a = hull();
    const b = hull();
    expect(matchReadiness(fit(2), [a, b, ...loaded(a, 1), ...loaded(b, 1)]).ready).toBe(false);
  });

  it('takes the one hull of two that matches', () => {
    const a = hull();
    const b = hull(THERE);
    const result = matchReadiness(fit(2), [a, b, ...loaded(a, 1), ...loaded(b, 2)]);
    expect(result.ready).toBe(true);
    expect(result.ship?.placeId).toBe(THERE);
  });

  it('needs drones in the bay, a charge in each launcher and the full cargo', () => {
    const ship = hull();
    const fitting = fit(2, {
      drones: [{ typeId: DRONE, quantity: 5, state: 'active' }],
      cargo: [{ typeId: PASTE, quantity: 50 }],
    });
    const result = matchReadiness(fitting, [
      ship,
      ...loaded(ship, 2, 1),
      asset(DRONE, ship.item_id, 'DroneBay', { quantity: 4 }),
      asset(PASTE, ship.item_id, 'Cargo', { quantity: 10 }),
    ]);
    expect([...result.ship!.missing]).toEqual([
      [MISSILE, 1],
      [DRONE, 1],
      [PASTE, 40],
    ]);
  });

  it('reads ammo in cargo as aboard, not as something to buy', () => {
    const ship = hull();
    const ammo = asset(MISSILE, ship.item_id, 'Cargo', { quantity: 100 });
    const result = matchReadiness(fit(1), [ship, ...loaded(ship, 1, 0), ammo]);
    expect(result.ready).toBe(false);
    expect(result.ship?.missing.size).toBe(0);
    expect(result.ship?.aboard.get(MISSILE)).toBe(1);
  });

  it('prefers the hull at the chosen place on a tie', () => {
    const a = hull();
    const b = hull(THERE);
    expect(matchReadiness(fit(1), [a, b], THERE).ship?.placeId).toBe(THERE);
  });

  it('ignores a packaged hull', () => {
    expect(matchReadiness(fit(0), [asset(HULL, HERE)])).toEqual({ ready: false, ship: null });
  });
});

describe('shoppingList', () => {
  const bare = fit(4, {
    modules: fit(4).modules.map((module) => ({ ...module, chargeTypeId: undefined })),
  });

  it('buys what is not loose here, ignoring fitted, elsewhere and assembled stock', () => {
    const other = asset(99, HERE, 'Hangar', { is_singleton: true });
    const assets = [
      other,
      asset(LAUNCHER, other.item_id, 'HiSlot0', { is_singleton: true }),
      asset(LAUNCHER, HERE, 'Hangar', { quantity: 2 }),
      asset(LAUNCHER, THERE, 'Hangar', { quantity: 2 }),
    ];
    const rows = shoppingList(bare, assets, HERE).rows;
    expect(rows).toEqual([
      { typeId: HULL, required: 1, available: 0, missing: 1, aboard: 0 },
      { typeId: LAUNCHER, required: 4, available: 2, missing: 2, aboard: 0 },
    ]);
  });

  it('counts station container contents and reports exact coverage', () => {
    const box = asset(77, HERE, 'Hangar', { is_singleton: true });
    const assets = [
      box,
      asset(LAUNCHER, box.item_id, 'Unlocked', { quantity: 4 }),
      asset(HULL, HERE),
    ];
    expect(shoppingList(bare, assets, HERE).rows.every((row) => row.missing === 0)).toBe(true);
  });

  it('lists only what the closest hull lacks and says where it is', () => {
    const ship = hull(THERE);
    const assets = [ship, ...loaded(ship, 3), asset(LAUNCHER, ship.item_id, 'Cargo')];
    const result = shoppingList(fit(4), assets, HERE);
    expect(result.shipPlaceId).toBe(THERE);
    expect(result.rows).toEqual([
      { typeId: MISSILE, required: 1, available: 0, missing: 1, aboard: 0 },
      { typeId: LAUNCHER, required: 0, available: 0, missing: 0, aboard: 1 },
    ]);
  });
});
