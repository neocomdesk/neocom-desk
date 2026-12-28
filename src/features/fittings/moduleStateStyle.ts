import type { FittingItemState } from '@/engine/fittings/types';

export const MODULE_STATE_STYLE: Record<FittingItemState, { text: string }> = {
  offline: { text: 'text-text-dim' },
  online: { text: 'text-accent' },
  active: { text: 'text-success' },
  overload: { text: 'text-warning' },
};

export const RING_STATE_BORDER: Record<FittingItemState, string> = {
  offline: 'border-text-dim',
  online: 'border-line-bright',
  active: 'border-success',
  overload: 'border-danger',
};
