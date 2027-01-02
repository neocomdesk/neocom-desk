import { describe, expect, it } from 'vitest';
import { planCall } from './planCall';

describe('planCall', () => {
  it('says sell when profit after fees is positive', () => {
    expect(planCall(1, 90, 100)).toBe('sell');
  });

  it('says own use when building is no dearer than buying but selling loses', () => {
    expect(planCall(-4, 99, 100)).toBe('ownUse');
    expect(planCall(0, 100, 100)).toBe('ownUse');
  });

  it('says buy when building costs more than buying', () => {
    expect(planCall(-10, 101, 100)).toBe('buy');
  });

  it('is unknown without a profit, a cost or a price', () => {
    expect(planCall(null, 90, 100)).toBe('unknown');
    expect(planCall(5, null, 100)).toBe('unknown');
    expect(planCall(5, 90, null)).toBe('unknown');
  });
});
