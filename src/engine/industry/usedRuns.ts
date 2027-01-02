import type { ProductionRunRecord, UsedRun } from '@/db';
import { sum } from '../math';

export interface RunUsage {
  quantity: number;
  cost: number;
}

export function usedByRun(
  runs: readonly { usedRuns?: readonly UsedRun[] }[]
): Map<string, RunUsage> {
  const used = new Map<string, RunUsage>();
  for (const { runId, quantity, cost } of runs.flatMap((run) => run.usedRuns ?? [])) {
    const total = used.get(runId) ?? { quantity: 0, cost: 0 };
    used.set(runId, { quantity: total.quantity + quantity, cost: total.cost + cost });
  }
  return used;
}

export interface BuiltSource {
  runId: string;
  typeID: number;
  available: number;
  unitCost: number;
  loggedAt: number;
}

export function allocateFromRuns(sources: readonly BuiltSource[], needed: number): UsedRun[] {
  const taken: UsedRun[] = [];
  let left = needed;
  for (const source of [...sources].sort((a, b) => a.loggedAt - b.loggedAt)) {
    const quantity = Math.min(left, source.available);
    if (quantity <= 0) continue;
    left -= quantity;
    taken.push({ runId: source.runId, quantity, cost: quantity * source.unitCost });
  }
  return taken;
}

export interface BuiltInputLine {
  typeID: number;
  quantity: number;
  remainingQuantity: number;
  lineCost: number;
}

export interface BuiltInputOffer {
  typeID: number;
  quantity: number;
  cost: number;
  replaced: number;
  available: number;
  usedRuns: UsedRun[];
}

export function builtInputOffers(
  lines: readonly BuiltInputLine[],
  sources: readonly BuiltSource[]
): BuiltInputOffer[] {
  return lines.flatMap((line) => {
    const matching = sources.filter((source) => source.typeID === line.typeID);
    const usedRuns = allocateFromRuns(matching, line.quantity);
    if (usedRuns.length === 0) return [];
    const quantity = sum(usedRuns.map((used) => used.quantity));
    const cost = sum(usedRuns.map((used) => used.cost));
    const charged = Math.min(
      line.remainingQuantity,
      Math.max(0, quantity - (line.quantity - line.remainingQuantity))
    );
    const replaced = charged > 0 ? (line.lineCost / line.remainingQuantity) * charged : 0;
    const available = sum(matching.map((source) => source.available));
    return [{ typeID: line.typeID, quantity, cost, replaced, available, usedRuns }];
  });
}

export interface BuiltLink {
  run: ProductionRunRecord | undefined;
  quantity: number;
  cost: number;
}

export function builtLinks(
  runs: readonly ProductionRunRecord[],
  allRuns: readonly ProductionRunRecord[]
): { usedIn: BuiltLink[]; builtFrom: BuiltLink[] } {
  const here = new Set(runs.map((run) => run.id));
  const byId = new Map(allRuns.map((run) => [run.id, run]));
  return {
    usedIn: allRuns.flatMap((run) => {
      const taken = (run.usedRuns ?? []).filter((used) => here.has(used.runId));
      if (taken.length === 0) return [];
      const quantity = sum(taken.map((used) => used.quantity));
      return [{ run, quantity, cost: sum(taken.map((used) => used.cost)) }];
    }),
    builtFrom: runs.flatMap((run) =>
      (run.usedRuns ?? []).map(({ runId, quantity, cost }) => ({
        run: byId.get(runId),
        quantity,
        cost,
      }))
    ),
  };
}
