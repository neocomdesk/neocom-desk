import { KIND_FILL } from '@/components/ui/kindTone';

export const SIDE_LETTERS = ['A', 'B', 'C'] as const;

const SIDE_FILL = [KIND_FILL.calendarEvent, KIND_FILL.industryJob, KIND_FILL.planetExtraction];

export const OTHERS_FILL = 'bg-line-bright';

export function sideFill(side: number | undefined): string {
  return (side === undefined ? undefined : SIDE_FILL[side]) ?? OTHERS_FILL;
}

export function sideColumns(count: number): string {
  return count > 2 ? 'xl:grid-cols-3' : 'md:grid-cols-2';
}
