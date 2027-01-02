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

export function withList(
  sourcing: MaterialSourcingMap | undefined,
  list: Pick<SavedList, 'materials'>
): MaterialSourcingMap {
  const next: MaterialSourcingMap = { ...sourcing };
  for (const { typeID, target } of list.materials) {
    if (target === undefined) continue;
    const have = next[typeID]?.ownedQuantity ?? 0;
    next[typeID] = { ...next[typeID], ownedQuantity: Math.max(have, target) };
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
