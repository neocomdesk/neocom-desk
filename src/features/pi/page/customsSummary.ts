import { highsecCustomsRate } from '../customsRate';

export interface CustomsSummary {
  rate: number | null;
  assumed: boolean;
}

export function customsSummary(
  rows: readonly { taxRate: number; taxAssumed: boolean }[],
  customsSkill: number | null
): CustomsSummary {
  if (rows.length === 0) return { rate: highsecCustomsRate(customsSkill), assumed: true };
  const rates = new Set(rows.map((row) => row.taxRate));
  return {
    rate: rates.size === 1 ? [...rates][0] : null,
    assumed: rows.some((row) => row.taxAssumed),
  };
}
