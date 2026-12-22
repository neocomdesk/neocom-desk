import { fittingItemCounts } from '@/engine/fittings/fittingExport';
import type { Fitting } from '@/engine/fittings/types';
import { FITTING_SLOT_PATTERN, isShipBayFlag } from '@/engine/assetTree';

export interface ReadinessAsset {
  item_id: number;
  type_id: number;
  quantity: number;
  location_id: number;
  location_type: string;
  location_flag: string;
  is_singleton: boolean;
}

export interface MatchedShip {
  placeId: number;
  placeType: string;
  missing: Map<number, number>;
  aboard: Map<number, number>;
}

export interface Readiness {
  ready: boolean;
  ship: MatchedShip | null;
}

export interface ShoppingRow {
  typeId: number;
  required: number;
  available: number;
  missing: number;
  aboard: number;
}

export interface ShoppingList {
  rows: ShoppingRow[];
  shipPlaceId: number | null;
  shipPlaceType: string | null;
}

const FIGHTER_FLAG = /^Fighter(Bay|Tube\d*)$/;
const CARRIED_SHIP_FLAG = /^(Ship|Fleet)Hangar$/;

type Counts = Map<number, number>;

const add = (counts: Counts, typeId: number, quantity: number) =>
  counts.set(typeId, (counts.get(typeId) ?? 0) + quantity);

function childrenOf(assets: readonly ReadinessAsset[]): Map<number, ReadinessAsset[]> {
  const children = new Map<number, ReadinessAsset[]>();
  for (const asset of assets) {
    const held = children.get(asset.location_id);
    if (held) held.push(asset);
    else children.set(asset.location_id, [asset]);
  }
  return children;
}

function rootOf(
  asset: ReadinessAsset,
  byItemId: ReadonlyMap<number, ReadinessAsset>
): ReadinessAsset {
  const seen = new Set<number>();
  let current = asset;
  for (;;) {
    const parent = byItemId.get(current.location_id);
    if (!parent || seen.has(parent.item_id)) return current;
    seen.add(parent.item_id);
    current = parent;
  }
}

function compare(
  fitting: Fitting,
  contents: readonly ReadinessAsset[],
  children: ReadonlyMap<number, readonly ReadinessAsset[]>
): Pick<MatchedShip, 'missing' | 'aboard'> {
  const slots = new Map<string, ReadinessAsset[]>();
  const drones: Counts = new Map();
  const fighters: Counts = new Map();
  const cargo: Counts = new Map();
  const stow = (item: ReadinessAsset) => {
    add(cargo, item.type_id, item.quantity);
    children.get(item.item_id)?.forEach(stow);
  };
  for (const item of contents) {
    const flag = item.location_flag;
    if (FITTING_SLOT_PATTERN.test(flag)) slots.set(flag, [...(slots.get(flag) ?? []), item]);
    else if (flag === 'DroneBay') add(drones, item.type_id, item.quantity);
    else if (FIGHTER_FLAG.test(flag)) add(fighters, item.type_id, item.quantity);
    else stow(item);
  }

  const missing: Counts = new Map();
  const aboard: Counts = new Map();
  const wanted = new Map<number, { count: number; charges: number[] }>();
  for (const module of fitting.modules) {
    const entry = wanted.get(module.typeId) ?? { count: 0, charges: [] };
    entry.count += 1;
    if (module.chargeTypeId !== undefined) entry.charges.push(module.chargeTypeId);
    wanted.set(module.typeId, entry);
  }
  const uncharged: number[] = [];
  const spare = new Map(cargo);
  for (const item of fitting.cargo) add(spare, item.typeId, -item.quantity);
  for (const [typeId, { count, charges }] of wanted) {
    const fitted = [...slots.values()].filter((held) => held.some((i) => i.type_id === typeId));
    const short = count - fitted.length;
    if (short > 0) {
      const stowed = Math.min(short, Math.max(spare.get(typeId) ?? 0, 0));
      if (stowed > 0) add(aboard, typeId, stowed);
      if (short > stowed) add(missing, typeId, short - stowed);
    }
    const charged = fitted.filter((held) => held.length > 1).length;
    uncharged.push(...charges.slice(charged));
  }
  for (const typeId of uncharged) {
    const stowed = (spare.get(typeId) ?? 0) > 0;
    if (stowed) spare.set(typeId, spare.get(typeId)! - 1);
    add(stowed ? aboard : missing, typeId, 1);
  }

  const bays: [{ typeId: number; quantity: number }[], Counts][] = [
    [fitting.drones, drones],
    [fitting.fighters ?? [], fighters],
    [fitting.cargo, cargo],
  ];
  for (const [required, held] of bays) {
    const need: Counts = new Map();
    for (const item of required) add(need, item.typeId, item.quantity);
    for (const [typeId, quantity] of need) {
      const short = quantity - (held.get(typeId) ?? 0);
      if (short > 0) add(missing, typeId, short);
    }
  }
  return { missing, aboard };
}

const total = (counts: Counts) => [...counts.values()].reduce((sum, n) => sum + n, 0);

export function matchReadiness(
  fitting: Fitting,
  assets: readonly ReadinessAsset[],
  preferredPlaceId?: number
): Readiness {
  const children = childrenOf(assets);
  const byItemId = new Map(assets.map((a) => [a.item_id, a]));
  let best: (MatchedShip & { short: number }) | null = null;
  for (const hull of assets) {
    if (hull.type_id !== fitting.shipTypeId || !hull.is_singleton) continue;
    const { missing, aboard } = compare(fitting, children.get(hull.item_id) ?? [], children);
    const short = total(missing) + total(aboard);
    const root = rootOf(hull, byItemId);
    const better =
      !best ||
      short < best.short ||
      (short === best.short && root.location_id === preferredPlaceId);
    if (!better) continue;
    best = {
      placeId: root.location_id,
      placeType: root.location_type,
      missing,
      aboard,
      short,
    };
  }
  if (!best) return { ready: false, ship: null };
  const { short, ...ship } = best;
  return { ready: short === 0, ship };
}

function looseAt(assets: readonly ReadinessAsset[], placeId: number, hullTypeId: number): Counts {
  const byItemId = new Map(assets.map((a) => [a.item_id, a]));
  const children = childrenOf(assets);
  const inShip = (flag: string) => isShipBayFlag(flag) || CARRIED_SHIP_FLAG.test(flag);
  const assembled = (item: ReadinessAsset) =>
    item.is_singleton &&
    (item.type_id === hullTypeId ||
      (children.get(item.item_id) ?? []).some((c) => inShip(c.location_flag)));
  const loose: Counts = new Map();
  for (const asset of assets) {
    if (assembled(asset)) continue;
    const seen = new Set<number>();
    let current = asset;
    let held = true;
    for (;;) {
      const parent = byItemId.get(current.location_id);
      if (!parent || seen.has(parent.item_id)) break;
      if (inShip(current.location_flag) || assembled(parent)) {
        held = false;
        break;
      }
      seen.add(parent.item_id);
      current = parent;
    }
    if (held && current.location_id === placeId) add(loose, asset.type_id, asset.quantity);
  }
  return loose;
}

export function shoppingList(
  fitting: Fitting,
  assets: readonly ReadinessAsset[],
  placeId: number
): ShoppingList {
  const { ship } = matchReadiness(fitting, assets, placeId);
  const need = ship?.missing ?? fittingItemCounts({ ...fitting, implantSet: undefined });
  const loose = looseAt(assets, placeId, fitting.shipTypeId);
  const rows: ShoppingRow[] = [...need].map(([typeId, required]) => {
    const available = Math.min(loose.get(typeId) ?? 0, required);
    const aboard = ship?.aboard.get(typeId) ?? 0;
    return { typeId, required, available, missing: required - available, aboard };
  });
  for (const [typeId, aboard] of ship?.aboard ?? []) {
    if (!need.has(typeId)) {
      rows.push({ typeId, required: 0, available: 0, missing: 0, aboard });
    }
  }
  return {
    rows,
    shipPlaceId: ship?.placeId ?? null,
    shipPlaceType: ship?.placeType ?? null,
  };
}
