import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { createVettingFixture } from '@/storybook/vettingFixture';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useVettingOverview } from './useVettingOverview';
import { setVettingBackendOverride } from './vettingBackend';

vi.mock('../owner', () => ({ useActiveCorporationId: () => 98000001 }));

afterEach(() => {
  setVettingBackendOverride(null);
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: false });
});

describe('useVettingOverview', () => {
  it('reads again after switching away and back, over an earlier saved answer', async () => {
    const fixture = createVettingFixture();
    setVettingBackendOverride(fixture);
    const on = (id: number) =>
      act(() => useActiveCharacter.setState({ activeCharacterId: id, hydrated: true }));
    on(1);
    const { result } = renderHook(() => useVettingOverview());
    const shown = () =>
      result.current.state.status === 'ready' ? result.current.state.overview.reviews.length : -1;
    await waitFor(() => expect(shown()).toBeGreaterThan(0));
    const full = shown();
    const overview = await fixture.overview(1, 98000001);
    act(() => result.current.replace({ ...overview, reviews: [] }));
    expect(shown()).toBe(0);
    on(2);
    await waitFor(() => expect(shown()).toBe(full));
    on(1);
    await waitFor(() => expect(shown()).toBe(full));
  });
});
