import type { LossRow } from './killIndexKeys.js';

export const SAME_FIT_SHARE = 0.7;
export const MAX_LOSSES_COMPARED = 300;

export type TypeTest = (typeId: number) => boolean;

export interface CommonFit {
  killmailId: number;
  alike: number;
  of: number;
  pilots: number;
}

function sameFit(a: readonly number[], b: readonly number[]): boolean {
  const most = Math.max(a.length, b.length);
  let shared = 0;
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) {
      shared += 1;
      i += 1;
      j += 1;
    } else if (a[i] < b[j]) i += 1;
    else j += 1;
  }
  return shared / most >= SAME_FIT_SHARE;
}

export function commonFit(losses: readonly LossRow[], isModule: TypeTest): CommonFit | null {
  const compared = [...losses].sort((a, b) => b[0] - a[0]).slice(0, MAX_LOSSES_COMPARED);
  const groups = new Map<string, { modules: number[]; rows: LossRow[] }>();
  for (const row of compared) {
    const modules = row[5]
      .filter((typeId, i) => i % 2 === 1 && isModule(typeId))
      .sort((a, b) => a - b);
    if (modules.length === 0) continue;
    const group = groups.get(modules.join());
    if (group) group.rows.push(row);
    else groups.set(modules.join(), { modules, rows: [row] });
  }
  let best: LossRow[] = [];
  for (const { modules } of groups.values()) {
    const alike = [...groups.values()]
      .filter((other) => sameFit(modules, other.modules))
      .flatMap((other) => other.rows);
    if (alike.length > best.length) best = alike;
  }
  if (best.length === 0) return null;
  return {
    killmailId: Math.max(...best.map((row) => row[0])),
    alike: best.length,
    of: compared.length,
    pilots: new Set(best.map((row) => row[6])).size,
  };
}
