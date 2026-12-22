import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useStableCallback, useStableItems } from './stableIdentity';

const byId = (item: { id: number }) => item.id;

describe('useStableCallback', () => {
  it('keeps one identity and calls the latest function', () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(({ fn }) => useStableCallback(fn), {
      initialProps: { fn: first },
    });
    const stable = result.current;
    rerender({ fn: second });
    expect(result.current).toBe(stable);
    stable(7);
    expect(second).toHaveBeenCalledWith(7);
    expect(first).not.toHaveBeenCalled();
  });
});

describe('useStableItems', () => {
  it('keeps the previous object for an unchanged item and takes the new one for a changed item', () => {
    const { result, rerender } = renderHook(({ items }) => useStableItems(items, byId), {
      initialProps: {
        items: [
          { id: 1, name: 'a' },
          { id: 2, name: 'b' },
        ],
      },
    });
    const [one, two] = result.current;
    rerender({
      items: [
        { id: 1, name: 'a' },
        { id: 2, name: 'c' },
      ],
    });
    expect(result.current[0]).toBe(one);
    expect(result.current[1]).not.toBe(two);
    expect(result.current[1].name).toBe('c');
  });
});
