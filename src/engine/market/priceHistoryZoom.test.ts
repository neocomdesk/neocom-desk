import { describe, expect, it } from 'vitest';
import { panDomain, zoomDomain } from './priceHistoryZoom';

const FIT: [number, number] = [100, 200];

describe('zoomDomain', () => {
  it('shrinks the span around the anchor, which keeps its price', () => {
    expect(zoomDomain([100, 200], 0.5, 0.25, FIT)).toEqual([112.5, 162.5]);
  });

  it('never goes below zero', () => {
    expect(zoomDomain([10, 110], 3, 0.5, FIT)).toEqual([0, 300]);
  });

  it('stops at a narrowest and a widest span', () => {
    const [lo, hi] = zoomDomain([100, 200], 0.000001, 0.5, FIT);
    expect(hi - lo).toBeCloseTo(1);
    const [wideLo, wideHi] = zoomDomain([100, 200], 1_000_000, 0.5, FIT);
    expect(wideHi - wideLo).toBeCloseTo(2000);
  });
});

describe('panDomain', () => {
  it('moves by a share of the span', () => {
    expect(panDomain([100, 200], 0.25)).toEqual([125, 225]);
    expect(panDomain([100, 200], -0.25)).toEqual([75, 175]);
  });

  it('stops at zero without changing the span', () => {
    expect(panDomain([10, 110], -1)).toEqual([0, 100]);
  });
});
