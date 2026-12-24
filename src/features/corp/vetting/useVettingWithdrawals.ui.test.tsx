import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { createVettingFixture, VETTING_FIXTURE_REVIEWS } from '@/storybook/vettingFixture';
import { useVettingWithdrawals } from './useVettingWithdrawals';
import { setVettingBackendOverride } from './vettingBackend';

afterEach(() => setVettingBackendOverride(null));

describe('useVettingWithdrawals', () => {
  it('settles a pending withdrawal before the member is asked again', async () => {
    const fixture = createVettingFixture({ delayMs: 20 });
    setVettingBackendOverride(fixture);
    const { reviews } = await fixture.overview(1, 2);
    const waiting = reviews.find((row) => row.id === VETTING_FIXTURE_REVIEWS.waiting)!;
    const { result } = renderHook(() => useVettingWithdrawals(1, 2, vi.fn()), {
      wrapper: MemoryRouter,
    });

    act(() => result.current.withdraw(waiting));
    expect(result.current.shown([waiting])).toEqual([]);
    expect(fixture.calls.some((call) => call.method === 'withdrawRequest')).toBe(false);

    await act(() => result.current.settle());
    expect(result.current.shown([waiting])).toMatchObject([{ id: waiting.id, state: 'withdrawn' }]);
    expect(result.current.toast.items).toEqual([]);
  });
});
