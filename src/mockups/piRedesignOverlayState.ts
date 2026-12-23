import { createContext, useContext } from 'react';
import type { PlanetType } from '@/engine/pi/goalTypes';

export interface HomeSystem {
  id: number;
  name: string;
  highsec: boolean;
}

export const HOME: HomeSystem = { id: 30000001, name: 'Tanoo', highsec: true };

export type Overlay =
  | { kind: 'chain'; typeId: number }
  | { kind: 'planet'; type: PlanetType; near?: HomeSystem }
  | { kind: 'how'; typeId: number }
  | { kind: 'richness'; colonyId: string }
  | { kind: 'customs' }
  | { kind: 'product' }
  | { kind: 'explainer' };

export const OverlayContext = createContext<(overlay: Overlay | null) => void>(() => undefined);

export const useOverlay = () => useContext(OverlayContext);

export type PiState = 'ready' | 'loading' | 'loggedOut' | 'failed' | 'none' | 'noPrices';

export const PricedContext = createContext(true);

export const usePriced = () => useContext(PricedContext);
