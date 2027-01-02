import { effectiveMaterialQuantity } from '@/engine/industry/materials';

const SECONDS_PER_DAY = 86_400;

export const REACTION_MIX_MAX_DAYS = 30;

export interface ReactionFormula {
  key: string;
  characterId: number;
  productTypeId: number;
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

export interface ReactionMix {
  jobs: ReactionJob[];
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

function fill(input: ReactionMixInput, score: (job: ReactionJob) => number): ReactionJob[] {
  const { formulas, days } = input;
  const copiesLeft = new Map(formulas.map((f) => [f.key, f.copies]));
  const slotsLeft = new Map(input.freeSlots);
  const unitsLeft = new Map(
    formulas.map((f) => [f.productTypeId, Math.floor((f.dailyUnits * input.sharePct * days) / 100)])
  );
  let budget = input.budget;
  const jobs: ReactionJob[] = [];

  while (jobs.length < input.slots) {
    let best: ReactionJob | null = null;
    for (const formula of formulas) {
      if ((copiesLeft.get(formula.key) ?? 0) < 1) continue;
      if ((slotsLeft.get(formula.characterId) ?? 0) < 1) continue;
      const fullRuns = Math.min(
        formula.maxRunsPerJob,
        Math.floor((days * SECONDS_PER_DAY) / formula.secondsPerRun)
      );
      const maxRuns = Math.min(
        fullRuns,
        Math.floor((unitsLeft.get(formula.productTypeId) ?? 0) / formula.unitsPerRun)
      );
      const job = longestAffordable(formula, maxRuns, budget);
      if (!job || job.profit <= 0) continue;
      if (best && score(job) <= score(best)) continue;
      const cappedBy = job.runs < maxRuns ? 'budget' : maxRuns < fullRuns ? 'sales' : null;
      best = { ...job, cappedBy };
    }
    if (!best) break;
    jobs.push(best);
    budget -= best.cost;
    copiesLeft.set(best.formulaKey, copiesLeft.get(best.formulaKey)! - 1);
    slotsLeft.set(best.characterId, slotsLeft.get(best.characterId)! - 1);
    const formula = formulas.find((f) => f.key === best.formulaKey)!;
    unitsLeft.set(
      best.productTypeId,
      unitsLeft.get(best.productTypeId)! - best.runs * formula.unitsPerRun
    );
  }
  return jobs;
}

const totalProfit = (jobs: readonly ReactionJob[]) =>
  jobs.reduce((sum, job) => sum + job.profit, 0);

export function planReactionMix(input: ReactionMixInput): ReactionMix {
  const bySlot = fill(input, (job) => job.profit);
  const byIsk = fill(input, (job) => job.profit / job.cost);
  const jobs = totalProfit(byIsk) > totalProfit(bySlot) ? byIsk : bySlot;

  const materials = new Map<number, number>();
  for (const job of jobs) {
    for (const { typeId, quantity } of job.materials) {
      materials.set(typeId, (materials.get(typeId) ?? 0) + quantity);
    }
  }
  return {
    jobs,
    spend: jobs.reduce((sum, job) => sum + job.cost, 0),
    profit: totalProfit(jobs),
    seconds: Math.max(0, ...jobs.map((job) => job.seconds)),
    materials: [...materials].map(([typeId, quantity]) => ({ typeId, quantity })),
  };
}
