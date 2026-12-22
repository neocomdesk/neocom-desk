import { createLocalSetting } from '@/lib/useLocalSetting';

export interface AppraisalFitPick {
  id: string;
  name: string;
  count: number;
}

export type AppraisalFitPicks = Readonly<Record<string, readonly AppraisalFitPick[]>>;

function isPick(value: unknown): value is AppraisalFitPick {
  if (value === null || typeof value !== 'object') return false;
  const { id, name, count } = value as Record<string, unknown>;
  return (
    typeof id === 'string' &&
    typeof name === 'string' &&
    typeof count === 'number' &&
    Number.isSafeInteger(count) &&
    count >= 0
  );
}

export function parseAppraisalFitPicks(raw: unknown): AppraisalFitPicks | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  return Object.fromEntries(
    Object.entries(raw).map(([characterId, picks]) => [
      characterId,
      Array.isArray(picks) ? picks.filter(isPick) : [],
    ])
  );
}

export const useAppraisalFitPicks = createLocalSetting<AppraisalFitPicks>({
  key: 'appraisalFitPicks',
  defaultValue: {},
  parse: parseAppraisalFitPicks,
});
