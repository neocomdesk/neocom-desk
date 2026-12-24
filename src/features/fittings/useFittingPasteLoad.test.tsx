import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { FITTINGS_PATH } from './fittingRoutes';
import { useFittingPasteLoad } from './useFittingPasteLoad';
import type { FittingWorkspace } from './useFittingWorkspace';

function setup() {
  const load = vi.fn<FittingWorkspace['loadFromInput']>(async () => {});
  const { result, unmount } = renderHook(
    () => {
      useFittingPasteLoad(load);
      return useNavigate();
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <MemoryRouter
          initialEntries={[{ pathname: FITTINGS_PATH, state: { fittingLoadText: 'first' } }]}
        >
          {children}
        </MemoryRouter>
      ),
    }
  );
  const wanted = (call: number) => load.mock.calls[call][1]?.stillWanted?.();
  const go = (to: string, state?: unknown) => act(() => void result.current(to, { state }));
  return { load, wanted, go, unmount };
}

describe('useFittingPasteLoad', () => {
  it('loads a pasted fit once and still wants it while the pilot waits', () => {
    const { load, wanted, go } = setup();
    expect(load).toHaveBeenCalledTimes(1);
    expect(wanted(0)).toBe(true);
    go(`${FITTINGS_PATH}?q=rifter`);
    expect(wanted(0)).toBe(true);
  });

  it('drops the first of two pastes', () => {
    const { wanted, go } = setup();
    go(FITTINGS_PATH, { fittingLoadText: 'second' });
    expect(wanted(0)).toBe(false);
    expect(wanted(1)).toBe(true);
  });

  it('drops a load once another fit is open or the page is gone', () => {
    const opened = setup();
    opened.go(`${FITTINGS_PATH}?f=4.other`);
    expect(opened.wanted(0)).toBe(false);
    const left = setup();
    left.unmount();
    expect(left.wanted(0)).toBe(false);
  });
});
