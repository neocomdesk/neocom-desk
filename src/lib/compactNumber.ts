import { createLanguageNumberFormat } from './numberLocale';

const compact = createLanguageNumberFormat({
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatCompactNumber(value: number): string {
  return compact(Math.abs(value) >= 1000 ? Math.round(value) : value);
}
