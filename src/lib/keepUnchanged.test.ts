import { describe, expect, it } from 'vitest';
import { keepUnchanged } from './keepUnchanged';

describe('keepUnchanged', () => {
  it('keeps the previous object when the value is the same, and takes changed and new ones', () => {
    const same = { at: new Date(1) };
    const next = new Map([
      [1, { at: new Date(1) }],
      [2, { at: new Date(3) }],
      [3, { at: new Date(4) }],
    ]);
    const merged = keepUnchanged(
      new Map([
        [1, same],
        [2, { at: new Date(2) }],
      ]),
      next
    );
    expect(merged.get(1)).toBe(same);
    expect(merged.get(2)).toBe(next.get(2));
    expect(merged.get(3)).toBe(next.get(3));
  });

  it('returns the previous map when nothing changed', () => {
    const previous = new Map([[1, { a: 1 }]]);
    expect(keepUnchanged(previous, new Map([[1, { a: 1 }]]))).toBe(previous);
  });
});
