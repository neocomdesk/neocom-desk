import { describe, expect, it } from 'vitest';
import { parseAppraisalFitPicks } from './appraisalFitPicks';

describe('parseAppraisalFitPicks', () => {
  it('keeps stored picks, including an excluded row', () => {
    const stored = { '1': [{ id: 'a', name: 'Fit a', count: 0 }] };
    expect(parseAppraisalFitPicks(JSON.parse(JSON.stringify(stored)))).toEqual(stored);
  });

  it('rejects anything that is not a record', () => {
    expect(parseAppraisalFitPicks(null)).toBeNull();
    expect(parseAppraisalFitPicks([])).toBeNull();
  });

  it('drops a pick with a negative or fractional count', () => {
    const parsed = parseAppraisalFitPicks({
      '1': [
        { id: 'a', name: 'Fit a', count: -1 },
        { id: 'b', name: 'Fit b', count: 1.5 },
        { id: 'c', name: 'Fit c', count: 2 },
      ],
    });
    expect(parsed?.['1']).toEqual([{ id: 'c', name: 'Fit c', count: 2 }]);
  });
});
