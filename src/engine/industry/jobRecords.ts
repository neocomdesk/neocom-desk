import type { MaterialSourcingMap } from './types';

export interface RecordedMaterial {
  typeID: number;
  quantity: number;
  unitPrice: number | null;
  target?: number;
}

export interface RecordedJob {
  runs: number;
  startedAt: number;
  endsAt: number;
  materials: readonly RecordedMaterial[];
}

export interface SavedList {
  savedAt: number;
  materials: readonly RecordedMaterial[];
}

export type Quantities = ReadonlyMap<number, number>;

export interface JobProgress {
  done: number;
  running: number;
  left: number;
}

export function jobProgress(
  planRuns: number,
  jobs: readonly RecordedJob[],
  now: number
): JobProgress {
  let done = 0;
  let running = 0;
  for (const job of jobs) {
    if (job.endsAt <= now) done += job.runs;
    else running += job.runs;
  }
  return { done, running, left: Math.max(0, planRuns - done - running) };
}

export function materialsUsed(jobs: readonly RecordedJob[]): Quantities {
  const used = new Map<number, number>();
  for (const { materials } of jobs) {
    for (const { typeID, quantity } of materials) {
      used.set(typeID, (used.get(typeID) ?? 0) + quantity);
    }
  }
  return used;
}

export function raiseToTargets(
  stock: Readonly<Record<number, number>> | undefined,
  list: Pick<SavedList, 'materials'>
): Record<number, number> {
  const next: Record<number, number> = { ...stock };
  for (const { typeID, target } of list.materials) {
    if (target !== undefined) next[typeID] = Math.max(next[typeID] ?? 0, target);
  }
  return next;
}

export function withList(
  sourcing: MaterialSourcingMap | undefined,
  list: Pick<SavedList, 'materials'>
): MaterialSourcingMap {
  const owned = Object.fromEntries(
    Object.entries(sourcing ?? {}).map(([id, entry]) => [id, entry.ownedQuantity ?? 0])
  );
  const raised = raiseToTargets(owned, list);
  const next: MaterialSourcingMap = { ...sourcing };
  for (const { typeID, target } of list.materials) {
    if (target !== undefined) next[typeID] = { ...next[typeID], ownedQuantity: raised[typeID] };
  }
  return next;
}

export function withoutOwned(
  sourcing: MaterialSourcingMap | undefined
): MaterialSourcingMap | undefined {
  if (!sourcing) return undefined;
  const next: MaterialSourcingMap = {};
  for (const [id, entry] of Object.entries(sourcing)) {
    const kept = { ...entry };
    delete kept.ownedQuantity;
    next[Number(id)] = kept;
  }
  return next;
}

export function availableAfter(have: Quantities, used: Quantities): Quantities {
  const left = new Map<number, number>();
  for (const [typeID, quantity] of have) {
    const rest = quantity - (used.get(typeID) ?? 0);
    if (rest > 0) left.set(typeID, rest);
  }
  return left;
}

export function shortfall(need: Quantities, taken: Quantities): Quantities {
  const short = new Map<number, number>();
  for (const [typeID, quantity] of need) {
    const rest = quantity - (taken.get(typeID) ?? 0);
    if (rest > 0) short.set(typeID, rest);
  }
  return short;
}

export interface ShareMember {
  id: string;
  need: Quantities;
}

export function groupShares(
  stock: Quantities,
  members: readonly ShareMember[]
): Map<string, Quantities> {
  const pool = new Map(stock);
  const shares = new Map<string, Quantities>();
  for (const { id, need } of members) {
    const share = new Map<number, number>();
    for (const [typeID, quantity] of need) {
      const taken = Math.min(pool.get(typeID) ?? 0, quantity);
      if (taken <= 0) continue;
      share.set(typeID, taken);
      pool.set(typeID, pool.get(typeID)! - taken);
    }
    shares.set(id, share);
  }
  return shares;
}

export function planNextRuns(
  have: Quantities,
  used: Quantities,
  rows: readonly { id: string; lines: readonly RecordedMaterial[] }[]
) {
  const need = (lines: readonly RecordedMaterial[]) =>
    new Map(lines.map((line) => [line.typeID, line.quantity]));
  const taken = groupShares(
    availableAfter(have, used),
    rows.map((row) => ({ id: row.id, need: need(row.lines) }))
  );
  const short = rows.map((row) => {
    const prices = new Map(row.lines.map((line) => [line.typeID, line.unitPrice]));
    return {
      id: row.id,
      materials: [...shortfall(need(row.lines), taken.get(row.id)!)].map(([typeID, quantity]) => ({
        typeID,
        quantity,
        unitPrice: prices.get(typeID) ?? null,
      })),
    };
  });
  const toBuy = totalMaterials(short.map((row) => row.materials));
  const buys = new Map(
    short.map((row) => [
      row.id,
      row.materials.map((material) => ({
        ...material,
        target:
          Math.max(have.get(material.typeID) ?? 0, used.get(material.typeID) ?? 0) +
          toBuy.get(material.typeID)!.quantity,
      })),
    ])
  );
  return { taken, buys };
}

export function totalMaterials(
  lists: readonly (readonly RecordedMaterial[])[]
): Map<number, { quantity: number; unitPrice: number | null }> {
  const total = new Map<number, { quantity: number; unitPrice: number | null }>();
  for (const { typeID, quantity, unitPrice } of lists.flat()) {
    total.set(typeID, { quantity: (total.get(typeID)?.quantity ?? 0) + quantity, unitPrice });
  }
  return total;
}

export function spreadRuns(
  total: number,
  rows: readonly { id: string; left: number }[]
): Map<string, number> {
  let remaining = total;
  return new Map(
    rows.map(({ id, left }) => {
      const runs = Math.max(0, Math.min(left, remaining));
      remaining -= runs;
      return [id, runs];
    })
  );
}

export function splitStock(
  have: Quantities,
  rows: readonly { id: string; used: Quantities; need: Quantities }[]
): Map<string, Map<number, number>> {
  const usedShares = groupShares(
    have,
    rows.map((row) => ({ id: row.id, need: row.used }))
  );
  const allUsed = new Map<number, number>();
  for (const { used } of rows) {
    for (const [typeID, quantity] of used) {
      allUsed.set(typeID, (allUsed.get(typeID) ?? 0) + quantity);
    }
  }
  const restShares = groupShares(
    availableAfter(have, allUsed),
    rows.map((row) => ({ id: row.id, need: availableAfter(row.need, row.used) }))
  );
  return new Map(
    rows.map(({ id }) => {
      const share = new Map(usedShares.get(id));
      for (const [typeID, quantity] of restShares.get(id)!) {
        share.set(typeID, (share.get(typeID) ?? 0) + quantity);
      }
      return [id, share];
    })
  );
}
