import { describe, expect, it } from 'vitest';
import { nextPlanSort, parsePlanSort } from './buildPlanSort';

describe('stored plan sort', () => {
  it('cycles descending, ascending, then manual', () => {
    expect(nextPlanSort(null, 'cost')).toBe('cost:desc');
    expect(nextPlanSort(parsePlanSort('cost:desc'), 'cost')).toBe('cost:asc');
    expect(nextPlanSort(parsePlanSort('cost:asc'), 'cost')).toBe('manual');
  });

  it('reads manual and unknown values as no sort', () => {
    expect(parsePlanSort('manual')).toBeNull();
    expect(parsePlanSort('activity:desc')).toBeNull();
    expect(parsePlanSort('cost:sideways')).toBeNull();
    expect(parsePlanSort(3)).toBeNull();
  });
});
