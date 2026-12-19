import type { BuildPlanRecord } from '@/db';
import type { BuildGroup } from './buildGroups';
import type { GroupPlanFigures } from './groupPlanFigures';
import { computeGroupRollup } from './groupRollupView';
import type { ComparedBuildRow } from './useComparedBuildResults';

const MIN_GAIN_ISK = 1;

export interface CheapestMix {
  changes: Map<string, boolean>;
  saving: number;
  bought: number;
  built: number;
}

function canFlip(figure: GroupPlanFigures, buy: boolean): boolean {
  return buy ? figure.buyCost !== null : figure.buildCost !== null && !figure.buildIsFloor;
}

export function cheapestMix(
  group: Pick<BuildGroup, 'ownedStock' | 'boughtPlanIds'>,
  plans: readonly BuildPlanRecord[],
  rowByPlanId: ReadonlyMap<string, ComparedBuildRow>,
  figures: readonly GroupPlanFigures[]
): CheapestMix | null {
  const viewFor = (boughtPlanIds: string[]) =>
    computeGroupRollup({ ...group, boughtPlanIds }, plans, rowByPlanId);
  const current = new Set(group.boughtPlanIds);
  const start = viewFor([...current]);
  if (!start.complete) return null;

  let picked = current;
  let total = start.rollup.totalCost;
  for (;;) {
    let best: { picked: Set<string>; total: number } | null = null;
    for (const figure of figures) {
      const buy = !picked.has(figure.planId);
      if (!canFlip(figure, buy)) continue;
      const next = new Set(picked);
      if (buy) next.add(figure.planId);
      else next.delete(figure.planId);
      const { totalCost: cost, unpriceable } = viewFor([...next]).rollup;
      if (unpriceable && !start.rollup.unpriceable) continue;
      if (cost < (best?.total ?? total) - MIN_GAIN_ISK) best = { picked: next, total: cost };
    }
    if (!best) break;
    ({ picked, total } = best);
  }

  const changes = new Map<string, boolean>();
  for (const { id } of plans) {
    if (picked.has(id) !== current.has(id)) changes.set(id, picked.has(id));
  }
  if (changes.size === 0) return null;
  const bought = plans.filter((plan) => picked.has(plan.id)).length;
  return { changes, saving: start.rollup.totalCost - total, bought, built: plans.length - bought };
}
