import { describe, expect, it } from 'vitest';
import { isSellableStack } from './sellableStack';

describe('isSellableStack', () => {
  it('leaves out assembled items and blueprint copies', () => {
    expect(isSellableStack({})).toBe(true);
    expect(isSellableStack({ is_singleton: true })).toBe(false);
    expect(isSellableStack({ is_blueprint_copy: true })).toBe(false);
  });
});
