import { clamp } from '../math';

export type PriceDomain = [number, number];

const NARROWEST_SHARE = 0.01;
const WIDEST_MULTIPLE = 20;

function atOrAboveZero(lo: number, span: number): PriceDomain {
  const floor = Math.max(0, lo);
  return [floor, floor + span];
}

export function zoomDomain(
  [lo, hi]: PriceDomain,
  factor: number,
  anchor: number,
  fit: PriceDomain
): PriceDomain {
  const fitSpan = fit[1] - fit[0];
  const span = clamp((hi - lo) * factor, fitSpan * NARROWEST_SHARE, fitSpan * WIDEST_MULTIPLE);
  const held = lo + (hi - lo) * anchor;
  return atOrAboveZero(held - span * anchor, span);
}

export function panDomain([lo, hi]: PriceDomain, share: number): PriceDomain {
  const span = hi - lo;
  return atOrAboveZero(lo + span * share, span);
}
