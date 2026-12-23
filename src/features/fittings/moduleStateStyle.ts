import type { FittingItemState } from '@/engine/fittings/types';

export const MODULE_STATE_STYLE: Record<FittingItemState, { text: string }> = {
  offline: { text: 'text-text-dim' },
  online: { text: 'text-accent' },
  active: { text: 'text-success' },
  overload: { text: 'text-warning' },
};

export const RING_STATE_STYLE: Record<FittingItemState, { border: string; tint: string }> = {
  offline: { border: 'border-text-dim', tint: '' },
  online: { border: 'border-line-bright', tint: '' },
  active: { border: 'border-success', tint: 'bg-success/20' },
  overload: { border: 'border-danger', tint: 'bg-danger/20' },
};
