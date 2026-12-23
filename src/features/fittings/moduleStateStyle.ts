import type { FittingItemState } from '@/engine/fittings/types';

export const MODULE_STATE_STYLE: Record<FittingItemState, { text: string; border: string }> = {
  offline: { text: 'text-text-dim', border: 'border-text-dim' },
  online: { text: 'text-accent', border: 'border-accent' },
  active: { text: 'text-success', border: 'border-success' },
  overload: { text: 'text-warning', border: 'border-warning' },
};

export const RING_STATE_STYLE: Record<FittingItemState, { border: string; tint: string }> = {
  offline: { border: 'border-text-dim', tint: '' },
  online: { border: 'border-accent', tint: '' },
  active: { border: 'border-success', tint: 'bg-success/20' },
  overload: { border: 'border-danger', tint: 'bg-danger/20' },
};
