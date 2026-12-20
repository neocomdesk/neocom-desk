// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { markCurrent, resetCurrent } from '@/sync/freshness';
import { REWRITE_COLLECTIONS } from './syncReadiness';
import { useReloadOnceSynced } from './useReloadOnceSynced';

vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));

beforeEach(() => resetCurrent());

describe('useReloadOnceSynced', () => {
  it('reloads once every awaited character is current', () => {
    const reload = vi.fn();
    renderHook(() => useReloadOnceSynced([1, 2], reload));
    markCurrent(1, REWRITE_COLLECTIONS);
    expect(reload).not.toHaveBeenCalled();
    markCurrent(2, REWRITE_COLLECTIONS);
    expect(reload).toHaveBeenCalledTimes(1);
    markCurrent(2, REWRITE_COLLECTIONS);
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
