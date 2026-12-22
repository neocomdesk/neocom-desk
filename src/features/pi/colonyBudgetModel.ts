import type { PinLoad } from '@/engine/pi/types';
import type { PiData } from '@/sde/types';

function budgetAt(level: number, pi: PiData): { level: number; budget: PinLoad } {
  const table = pi.infrastructure.commandCenterUpgrades;
  const maxLevel = Math.max(table.length - 1, 0);
  const clamped = Math.min(Math.max(Math.trunc(level), 0), maxLevel);
  const row = table[clamped] ?? table[0];
  return { level: clamped, budget: { cpu: row.cpu, powergrid: row.powergrid } };
}

export function colonyBudget(upgradeLevel: number, pi: PiData): { level: number; budget: PinLoad } {
  return budgetAt(upgradeLevel, pi);
}

export interface MaxColonyBudget {
  level: number;
  assumed: boolean;
  budget: PinLoad;
}

export function maxColonyBudget(skillLevel: number | null, pi: PiData): MaxColonyBudget {
  return { ...budgetAt(skillLevel ?? 0, pi), assumed: skillLevel == null };
}

export function commandCenterHeadroom(
  load: { ccLevel: number; cpu: number | null; power: number | null },
  skillLevel: number | null,
  pi: PiData
): { limit: 'cpu' | 'power' | null; next: (PinLoad & { level: number }) | null } {
  const limit =
    load.cpu === null || load.power === null ? null : load.cpu > load.power ? 'cpu' : 'power';
  const current = budgetAt(load.ccLevel, pi);
  const upgrade = budgetAt(load.ccLevel + 1, pi);
  const allowed =
    skillLevel !== null && upgrade.level > current.level && skillLevel >= upgrade.level;
  return {
    limit,
    next: allowed
      ? {
          level: upgrade.level,
          cpu: upgrade.budget.cpu - current.budget.cpu,
          powergrid: upgrade.budget.powergrid - current.budget.powergrid,
        }
      : null,
  };
}
