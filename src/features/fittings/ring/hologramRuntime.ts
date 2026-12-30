import type { Hologram, SunPosition } from '@neocomdesk/eve-ship-hologram';
import { HOLOGRAM_URLS } from './skinsUrl';

export interface ShipLookScale {
  sun: SunPosition;
  dirt: { cleanest: number; usual: number; dirtiest: number };
}

export function loadShipLookScale(): Promise<ShipLookScale> {
  return import('@neocomdesk/eve-ship-hologram').then(({ DEFAULT_SUN, DIRT }) => ({
    sun: DEFAULT_SUN,
    dirt: DIRT,
  }));
}

let loading: Promise<Hologram> | null = null;

export function loadHologram(): Promise<Hologram> {
  loading ??= import('@neocomdesk/eve-ship-hologram').then(
    ({ createHologram }) => createHologram(HOLOGRAM_URLS),
    (error: unknown) => {
      loading = null;
      throw error;
    }
  );
  return loading;
}
