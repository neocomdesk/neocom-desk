import { describe, it, expect, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { SKILL_IDS } from '@/engine/industry/types';
import {
  LARGE_SKILL_INJECTOR_TYPE_ID,
  SKILL_EXTRACTOR_TYPE_ID,
} from '@/engine/skills/spExtraction';
import { useExtractionPrices } from './useExtractionPrices';

const SKILLED = 1;
const UNREADABLE = 2;

vi.mock('@/features/market/hub', () => ({
  useHubFor: () => ({ hubId: 'amarr', hydrated: true }),
}));
vi.mock('@/market/hubs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/market/hubs')>()),
  hubFeeDiscountFactor: () => 1,
}));
vi.mock('@/features/market/pagePricePercents', () => ({ usePricePercentFor: () => 100 }));
vi.mock('@/features/market/hubPricesAtPercent', () => ({
  getHubPricesAt: async () =>
    new Map([
      [LARGE_SKILL_INJECTOR_TYPE_ID, { sellMin: 1_000_000 }],
      [SKILL_EXTRACTOR_TYPE_ID, { sellMin: 300_000 }],
    ]),
}));
vi.mock('@/features/character/characterModifiers', () => ({
  loadCharacterModifiers: async (id: number) => {
    if (id === UNREADABLE) throw new Error('unreadable');
    return { skills: { [SKILL_IDS.accounting]: 5, [SKILL_IDS.brokerRelations]: 5 } };
  },
}));
vi.mock('@/features/character/standings', () => ({ loadCharacterStandings: async () => [] }));

describe('useExtractionPrices', () => {
  it("prices each pilot with their own skills, and base rates when they can't be read", async () => {
    const ids = [SKILLED, UNREADABLE];
    const { result } = renderHook(() => useExtractionPrices(ids));

    await waitFor(() => expect(result.current.loaded).toBe(true));

    expect(result.current.netById.get(SKILLED)).toBeCloseTo(651_250);
    expect(result.current.netById.get(UNREADABLE)).toBeCloseTo(595_000);
  });
});
