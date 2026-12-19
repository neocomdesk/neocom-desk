import type { OwnedStockChange } from './ownedStockOffer';

export type OwnedStockBulkKind = 'all' | 'none' | 'ore';

export type OwnedStockBulkMessage =
  | { kind: 'useAllDone' | 'useNoneDone' | 'oreDone'; count: number }
  | { kind: 'useAllNothing' | 'useNoneNothing' };

export interface OwnedStockBulkConfirmation {
  message: OwnedStockBulkMessage;
  undo: { kind: 'owned'; changes: OwnedStockChange[] } | null;
}

export function ownedStockBulkConfirmation(
  kind: OwnedStockBulkKind,
  changes: readonly OwnedStockChange[]
): OwnedStockBulkConfirmation {
  if (changes.length === 0) {
    return { message: { kind: kind === 'all' ? 'useAllNothing' : 'useNoneNothing' }, undo: null };
  }
  const done = { all: 'useAllDone', none: 'useNoneDone', ore: 'oreDone' } as const;
  return {
    message: { kind: done[kind], count: changes.length },
    undo: { kind: 'owned', changes: [...changes] },
  };
}
