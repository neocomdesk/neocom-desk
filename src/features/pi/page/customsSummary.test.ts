import { describe, expect, it } from 'vitest';
import { highsecCustomsRate } from '../customsRate';
import { customsSummary } from './customsSummary';

const row = (taxRate: number, taxAssumed = false) => ({ taxRate, taxAssumed });

describe('customsSummary', () => {
  it('names the rate only when every colony pays the same', () => {
    expect(customsSummary([row(0.1), row(0.1)], 3).rate).toBe(0.1);
    expect(customsSummary([row(0.1), row(0.05)], 3).rate).toBeNull();
  });

  it('with no colonies, says the highsec rate the estimates use', () => {
    expect(customsSummary([], 3)).toEqual({ rate: highsecCustomsRate(3), assumed: true });
  });

  it('says so when any rate is assumed', () => {
    expect(customsSummary([row(0.1), row(0.1, true)], 3).assumed).toBe(true);
    expect(customsSummary([row(0.1)], 3).assumed).toBe(false);
  });
});
