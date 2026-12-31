import type { ReactNode } from 'react';
import type { CharacterScopeReadoutProps } from '@/features/character/CharacterScopeReadout';

export type PaletteAltOutcome = { tone: 'status' | 'alert'; text: ReactNode } | null;

export interface PaletteAction {
  readonly id: string;
  readonly label: string;
  readonly keepOpen?: boolean;
  run(): void | PaletteAltOutcome | PromiseLike<PaletteAltOutcome>;
}

export interface PaletteResult {
  readonly id: string;
  readonly label: string;
  readonly sublabel?: string;
  readonly hint?: string;
  readonly locked?: boolean;
  run(): void;
  readonly primary?: { readonly id: string; readonly label: string };
  readonly actions?: readonly PaletteAction[];
}

export interface PaletteProvider {
  readonly id: string;
  readonly labelKey: string;
  readonly order: number;
  readonly errorKey?: string;
  readonly scope?: CharacterScopeReadoutProps;
  readonly minQueryLength?: number;
  readonly late?: boolean;
  claims?(query: string): boolean;
  search(
    query: string,
    signal: AbortSignal
  ): readonly PaletteResult[] | PromiseLike<readonly PaletteResult[]>;
}

export const GROUP_LIMIT = 6;
