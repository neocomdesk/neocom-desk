export interface OriginalBreakEvenInput {
  price: number | null;
  copyPricePerRun: number | null;
  copyJobFee: number | null;
  profitPerRun: number | null;
}

export function originalBreakEven({
  price,
  copyPricePerRun,
  copyJobFee,
  profitPerRun,
}: OriginalBreakEvenInput): { attempts: number | null; builtRuns: number | null } {
  const paidBackBy = (saving: number | null) =>
    price === null || saving === null || saving <= 0 ? null : Math.ceil(price / saving);
  return {
    attempts: paidBackBy(
      copyPricePerRun === null || copyJobFee === null ? null : copyPricePerRun - copyJobFee
    ),
    builtRuns: paidBackBy(profitPerRun),
  };
}
