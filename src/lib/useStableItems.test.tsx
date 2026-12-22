import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStableItems } from './useStableItems';

const byId = (item: { id: number }) => item.id;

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
