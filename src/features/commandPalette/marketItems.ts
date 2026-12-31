import { loadMarketTypes } from '@/sde/loadMarketSde';
import type { MarketTypeEntry } from '@/sde/marketTypes';

export interface MarketItemCatalogue {
  load(options?: { retry?: boolean }): Promise<readonly MarketTypeEntry[]>;
}

export function createMarketItemCatalogue(
  loadCatalogue: () => Promise<readonly MarketTypeEntry[]>
): MarketItemCatalogue {
  let pending: Promise<readonly MarketTypeEntry[]> | null = null;
  let failed = false;
  return {
    load({ retry = false } = {}) {
      if (retry && failed) {
        pending = null;
        failed = false;
      }
      pending ??= loadCatalogue().then(
        (catalogue) => catalogue,
        (error: unknown) => {
          failed = true;
          throw error;
        }
      );
      return pending;
    },
  };
}

export const marketItemCatalogue = createMarketItemCatalogue(() => loadMarketTypes());
