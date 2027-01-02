import { effectiveMaterialQuantity } from '@/engine/industry/materials';
import { sum } from '@/engine/math';
import { DAY_MS } from '@/lib/age';

const SECONDS_PER_DAY = DAY_MS / 1000;

export const REACTION_MIX_MAX_DAYS = 30;

export interface ReactionFormula {
  key: string;
  characterId: number;
  productTypeId: number;
  marketKey: string;
  copies: number;
  secondsPerRun: number;
  maxRunsPerJob: number;
  unitsPerRun: number;
  dailyUnits: number;
  materials: readonly { typeId: number; baseQuantity: number; unitPrice: number }[];
  materialModifier: number;
  feePerRun: number;
  revenuePerRun: number;
}

export interface ReactionMixInput {
  formulas: readonly ReactionFormula[];
  budget: number;
  slots: number;
  days: number;
  sharePct: number;
  freeSlots: ReadonlyMap<number, number>;
}

export interface ReactionQuantity {
  typeId: number;
  quantity: number;
}

export type ReactionCap = 'budget' | 'sales';

export interface ReactionJob {
  formulaKey: string;
  characterId: number;
  productTypeId: number;
  runs: number;
  cappedBy: ReactionCap | null;
  seconds: number;
  cost: number;
  profit: number;
  materials: ReactionQuantity[];
}

export type ReactionIdle = 'budget' | 'sales' | 'unprofitable' | 'formulas';

export interface ReactionMix {
  jobs: ReactionJob[];
  slots: number;
  idle: ReactionIdle | null;
  spend: number;
  profit: number;
  seconds: number;
  materials: ReactionQuantity[];
}

function jobOf(formula: ReactionFormula, runs: number): ReactionJob {
  const materials = formula.materials.map(({ typeId, baseQuantity }) => ({
    typeId,
    quantity: effectiveMaterialQuantity(baseQuantity, runs, formula.materialModifier),
  }));
  const cost = materials.reduce(
    (sum, { quantity }, i) => sum + quantity * formula.materials[i].unitPrice,
    formula.feePerRun * runs
  );
  return {
    formulaKey: formula.key,
    characterId: formula.characterId,
    productTypeId: formula.productTypeId,
    runs,
    cappedBy: null,
    seconds: runs * formula.secondsPerRun,
    cost,
    profit: formula.revenuePerRun * runs - cost,
    materials,
  };
}

function longestAffordable(
  formula: ReactionFormula,
  maxRuns: number,
  budget: number
): ReactionJob | null {
  let low = 0;
  let high = maxRuns;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (jobOf(formula, middle).cost <= budget) low = middle;
    else high = middle - 1;
  }
  return low > 0 ? jobOf(formula, low) : null;
}

function idleReason(reasons: ReadonlySet<ReactionIdle>): ReactionIdle {
  return (['budget', 'sales', 'unprofitable'] as const).find((r) => reasons.has(r)) ?? 'formulas';
}

function fill(
  input: ReactionMixInput,
  slots: number,
  score: (job: ReactionJob) => number
): { jobs: ReactionJob[]; idle: ReactionIdle | null } {
  const { formulas, days } = input;
  const copiesLeft = new Map(formulas.map((f) => [f.key, f.copies]));
  const slotsLeft = new Map(input.freeSlots);
  const unitsLeft = new Map(
    formulas.map((f) => [f.marketKey, Math.floor((f.dailyUnits * input.sharePct * days) / 100)])
  );
  let budget = input.budget;
  const jobs: ReactionJob[] = [];
  let reasons = new Set<ReactionIdle>();

  while (jobs.length < slots) {
    reasons = new Set();
    let best: { formula: ReactionFormula; job: ReactionJob } | null = null;
    for (const formula of formulas) {
      if ((copiesLeft.get(formula.key) ?? 0) < 1) continue;
      if ((slotsLeft.get(formula.characterId) ?? 0) < 1) continue;
      const fullRuns = Math.min(
        formula.maxRunsPerJob,
        Math.floor((days * SECONDS_PER_DAY) / formula.secondsPerRun)
      );
      const maxRuns = Math.min(
        fullRuns,
        Math.floor((unitsLeft.get(formula.marketKey) ?? 0) / formula.unitsPerRun)
      );
      if (maxRuns < 1) {
        if (fullRuns >= 1) reasons.add('sales');
        continue;
      }
      const job = longestAffordable(formula, maxRuns, budget);
      if (!job || job.profit <= 0) {
        reasons.add(!job && jobOf(formula, maxRuns).profit > 0 ? 'budget' : 'unprofitable');
        continue;
      }
      if (best && score(job) <= score(best.job)) continue;
      const cappedBy = job.runs < maxRuns ? 'budget' : maxRuns < fullRuns ? 'sales' : null;
      best = { formula, job: { ...job, cappedBy } };
    }
    if (!best) break;
    const { formula, job } = best;
    jobs.push(job);
    budget -= job.cost;
    copiesLeft.set(formula.key, copiesLeft.get(formula.key)! - 1);
    slotsLeft.set(formula.characterId, slotsLeft.get(formula.characterId)! - 1);
    unitsLeft.set(
      formula.marketKey,
      unitsLeft.get(formula.marketKey)! - job.runs * formula.unitsPerRun
    );
  }
  return { jobs, idle: jobs.length < slots ? idleReason(reasons) : null };
}

const totalProfit = (jobs: readonly ReactionJob[]) => sum(jobs.map((job) => job.profit));

export function planReactionMix(input: ReactionMixInput): ReactionMix {
  const slots = Math.min(input.slots, sum([...input.freeSlots.values()]));
  const bySlot = fill(input, slots, (job) => job.profit);
  const byIsk = fill(input, slots, (job) => job.profit / job.cost);
  const { jobs, idle } = totalProfit(byIsk.jobs) > totalProfit(bySlot.jobs) ? byIsk : bySlot;

  const materials = new Map<number, number>();
  for (const job of jobs) {
    for (const { typeId, quantity } of job.materials) {
      materials.set(typeId, (materials.get(typeId) ?? 0) + quantity);
    }
  }
  return {
    jobs,
    slots,
    idle,
    spend: sum(jobs.map((job) => job.cost)),
    profit: totalProfit(jobs),
    seconds: Math.max(0, ...jobs.map((job) => job.seconds)),
    materials: [...materials].map(([typeId, quantity]) => ({ typeId, quantity })),
  };
}
