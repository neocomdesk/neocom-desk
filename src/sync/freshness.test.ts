import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CURRENT_WINDOW_MS,
  isCurrent,
  markCurrent,
  resetCurrent,
  subscribeCurrent,
} from './freshness';

beforeEach(() => resetCurrent());

describe('freshness', () => {
  it('needs every collection confirmed for that character', () => {
    markCurrent(1, ['payees'], 1000);
    expect(isCurrent(1, ['payees'], 1000)).toBe(true);
    expect(isCurrent(1, ['payees', 'fittings'], 1000)).toBe(false);
    expect(isCurrent(2, ['payees'], 1000)).toBe(false);
  });

  it('expires after the window', () => {
    markCurrent(1, ['payees'], 1000);
    expect(isCurrent(1, ['payees'], 1000 + CURRENT_WINDOW_MS)).toBe(true);
    expect(isCurrent(1, ['payees'], 1001 + CURRENT_WINDOW_MS)).toBe(false);
  });

  it('tells subscribers when something is confirmed', () => {
    const listener = vi.fn();
    const stop = subscribeCurrent(listener);
    markCurrent(1, ['payees']);
    stop();
    markCurrent(1, ['payees']);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
