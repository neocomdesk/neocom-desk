import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { KillRow, LossRow } from '../../../functions/src/killIndexKeys';
import { readKillIndex, type KillIndexRead } from './killIndex';
import { usePilotIndex } from './usePilotIndex';

vi.mock('./killIndex', () => ({ readKillIndex: vi.fn() }));
vi.mock('@/sde/loadSde', () => ({
  loadFittingSlots: async () => ({ 2046: 'low', 484: 'high' }),
}));

const PILOT = 91;
const CORPORATION = 98_000_001;
const NPC_CORPORATION = 1_000_009;
const SABRE = 22456;
const FIT = [11, 2046, 27, 484];
const kill: KillRow = [1, 100, 30000142, 587, 5, 0, 3, [SABRE, 1]];
const loss = (id: number, pilot: number): LossRow => [
  id,
  100,
  30000142,
  SABRE,
  4,
  FIT,
  pilot,
  CORPORATION,
  0,
];
const index = (kills: KillRow[], losses: LossRow[]): KillIndexRead => ({
  from: '2026-06-28',
  through: '2026-12-23',
  missing: ['2026-10-01'],
  entry: { kills, losses },
});

function answer(pilots: KillIndexRead | null, corporations: KillIndexRead | null = null) {
  vi.mocked(readKillIndex).mockImplementation(async (kind) =>
    kind === 'pilots' ? pilots : corporations
  );
}
const show = (corporationId = CORPORATION) =>
  renderHook(() => usePilotIndex(PILOT, corporationId)).result;
const kindsRead = () => vi.mocked(readKillIndex).mock.calls.map(([kind]) => kind);

beforeEach(() => vi.mocked(readKillIndex).mockReset());

describe('usePilotIndex', () => {
  it('gives nothing when the index cannot be read', async () => {
    answer(null);
    const result = show();
    expect(result.current).toBe('loading');
    await waitFor(() => expect(result.current).toBeNull());
  });

  it("reads a lost ship's fit from the pilot's own losses, without the corporation", async () => {
    answer(index([kill], [loss(9, PILOT)]));
    const result = show();
    await waitFor(() =>
      expect(result.current).toMatchObject({
        ships: [{ shipTypeId: SABRE, kills: 1, losses: 1, fit: { killmailId: 9, source: 'own' } }],
        missingDays: 1,
      })
    );
    expect(kindsRead()).toEqual(['pilots']);
  });

  it('borrows the fit of a ship they never lost from corpmates', async () => {
    answer(index([kill], []), index([], [loss(8, 50), loss(7, 51)]));
    const result = show();
    await waitFor(() =>
      expect(result.current).toMatchObject({
        ships: [{ fit: { killmailId: 8, alike: 2, source: 'corpmates' } }],
      })
    );
  });

  it('shows the ships without a fit when the corporation cannot be read, or is an NPC one', async () => {
    answer(index([kill], []));
    const result = show();
    await waitFor(() => expect(kindsRead()).toContain('corporations'));
    expect(result.current).toMatchObject({ ships: [{ fit: null }] });

    vi.mocked(readKillIndex).mockClear();
    const npc = show(NPC_CORPORATION);
    await waitFor(() => expect(npc.current).toMatchObject({ ships: [{ fit: null }] }));
    expect(kindsRead()).toEqual(['pilots']);
  });
});
