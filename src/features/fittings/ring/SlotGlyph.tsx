import type { ReactNode } from 'react';
import type { FittingSlotKind } from '@/engine/fittings/types';

const GLYPHS: Partial<Record<FittingSlotKind, ReactNode>> = {
  high: <path d="M0 -3V-10M2.6 1.5L8.7 5M-2.6 1.5L-8.7 5" />,
  medium: <path d="M-5 7L5 -7" />,
  low: <path d="M0 -7V7" />,
  rig: (
    <path d="M-3 -9A9.5 9.5 0 0 1 3 -9M9 -3A9.5 9.5 0 0 1 9 3M3 9A9.5 9.5 0 0 1 -3 9M-9 3A9.5 9.5 0 0 1 -9 -3" />
  ),
};

export function SlotGlyph({ rack }: { rack: FittingSlotKind }) {
  const glyph = GLYPHS[rack];
  if (!glyph) return null;
  return (
    <svg
      viewBox="-16 -16 32 32"
      aria-hidden="true"
      className="h-3/5 w-3/5 text-text-dim"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
    >
      <g transform={rack === 'rig' ? 'rotate(45)' : undefined}>{glyph}</g>
    </svg>
  );
}
