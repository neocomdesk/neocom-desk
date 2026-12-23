import { describe, expect, it } from 'vitest';
import { customsSummary } from './customsSummary';

const row = (taxRate: number, taxAssumed = false) => ({ taxRate, taxAssumed });

describe('customsSummary', () => {
  it('names the rate only when every colony pays the same', () => {
    expect(customsSummary([row(0.1), row(0.1)]).rate).toBe(0.1);
    expect(customsSummary([row(0.1), row(0.05)]).rate).toBeNull();
    expect(customsSummary([]).rate).toBeNull();
  });

  it('says so when any rate is assumed', () => {
    expect(customsSummary([row(0.1), row(0.1, true)]).assumed).toBe(true);
    expect(customsSummary([row(0.1)]).assumed).toBe(false);
  });
});
