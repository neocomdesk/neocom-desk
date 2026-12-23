import { describe, it, expect } from 'vitest';
import { loadPercent } from './planView';

describe('loadPercent', () => {
  it('is the used share of a budget in whole percent, never above 100', () => {
    expect(loadPercent(250, 1000)).toBe(25);
    expect(loadPercent(550, 1000)).toBe(55);
    expect(loadPercent(1500, 1000)).toBe(100);
  });
});
