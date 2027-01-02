import { describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useGoalJumps } from './useGoalJumps';

const HUB = 30000001;
const HOME = 30000002;
const AWAY = 30000003;
const basis = vi.hoisted(() => ({ key: 'k', hydrated: true, rules: {}, network: {} }));

vi.mock('@/features/route/jumpBasis', () => ({
  useSharedJumpBasis: () => basis,
  jumpsBetween: async (a: number, b: number) => ({ kind: 'known', jumps: a < b ? 4 : 7 }),
}));

const colonies = [
  { planet_id: 1, solar_system_id: HOME },
  { planet_id: 2, solar_system_id: AWAY },
];

describe('useGoalJumps', () => {
  it('counts each direction apart, since an Ansiblex can be one-way', async () => {
    const { result } = renderHook(() => useGoalJumps(colonies, HUB));
    await waitFor(() => expect(result.current).toBeDefined());
    const jumps = result.current!;
    expect(jumps(1, 2)).toBe(4);
    expect(jumps(2, 1)).toBe(7);
    expect(jumps(1, 'hub')).toBe(7);
    expect(jumps('hub', 1)).toBe(4);
  });
});
