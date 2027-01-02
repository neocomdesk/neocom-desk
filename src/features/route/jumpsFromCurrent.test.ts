import { describe, expect, it, vi } from 'vitest';
import { jumpsFromCurrent } from './jumpsFromCurrent';

const basis = vi.hoisted(() => vi.fn(async () => ({ rules: {}, network: {} })));
vi.mock('./currentSystem', () => ({ loadCurrentSystemId: async () => 30000001 }));
vi.mock('./jumpBasis', () => ({
  loadJumpBasis: basis,
  jumpsBetween: async () => ({ kind: 'known', jumps: 3 }),
}));

describe('jumpsFromCurrent', () => {
  it('judges Ansiblex access as the Character it counts for', async () => {
    expect(await jumpsFromCurrent(91, [30000002])).toEqual(new Map([[30000002, 3]]));
    expect(basis).toHaveBeenCalledWith(91);
  });
});
