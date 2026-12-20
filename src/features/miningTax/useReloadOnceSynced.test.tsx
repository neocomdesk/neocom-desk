// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markCurrent, resetCurrent } from '@/sync/freshness';
import { REWRITE_COLLECTIONS } from './syncReadiness';
import { useReloadOnceSynced } from './useReloadOnceSynced';

vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));
const sync = vi.hoisted(() => ({ scheduleSync: vi.fn() }));
vi.mock('@/sync', () => sync);

beforeEach(() => {
  resetCurrent();
  vi.clearAllMocks();
});

describe('useReloadOnceSynced', () => {
  it('asks for a pull of each awaited character', () => {
    renderHook(() => useReloadOnceSynced([1, 2], vi.fn()));
    expect(sync.scheduleSync).toHaveBeenCalledWith(1, { collections: REWRITE_COLLECTIONS });
    expect(sync.scheduleSync).toHaveBeenCalledWith(2, { collections: REWRITE_COLLECTIONS });
  });

  it('reloads for the first character that lands, without waiting on one that cannot sync', () => {
    const reload = vi.fn();
    renderHook(() => useReloadOnceSynced([1, 2], reload));
    expect(reload).not.toHaveBeenCalled();
    markCurrent(1, REWRITE_COLLECTIONS);
    markCurrent(1, REWRITE_COLLECTIONS);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads at once when the pull landed while the snapshot was loading', () => {
    markCurrent(1, REWRITE_COLLECTIONS);
    const reload = vi.fn();
    renderHook(() => useReloadOnceSynced([1], reload));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('does nothing when nothing was deferred', () => {
    const reload = vi.fn();
    renderHook(() => useReloadOnceSynced([], reload));
    markCurrent(1, REWRITE_COLLECTIONS);
    expect(reload).not.toHaveBeenCalled();
  });
});
