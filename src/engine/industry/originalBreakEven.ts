export interface OriginalBreakEvenInput {
  price: number | null;
  copyPricePerRun: number | null;
  copyJobFee: number | null;
  build: { profit: number; blueprintCost: number; runs: number } | null;
  inventionCostPerRun: number | null;
}

export function originalBreakEven({
  price,
  copyPricePerRun,
  copyJobFee,
  build,
  inventionCostPerRun,
}: OriginalBreakEvenInput): { attempts: number | null; builtRuns: number | null } {
  const paidBackBy = (saving: number | null) =>
    price === null || saving === null || saving <= 0 ? null : Math.ceil(price / saving);
  return {
    attempts: paidBackBy(
      copyPricePerRun === null || copyJobFee === null ? null : copyPricePerRun - copyJobFee
    ),
    builtRuns: paidBackBy(
      build === null || build.runs <= 0 || inventionCostPerRun === null
        ? null
        : (build.profit + build.blueprintCost) / build.runs - inventionCostPerRun
    ),
  };
}
