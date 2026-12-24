import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EsiError, EsiOfflineError, EsiTimeoutError } from '@/esi/errors';

const post = vi.hoisted(() => vi.fn());
const fleetOf = vi.hoisted(() => vi.fn());
vi.mock('@/esi/endpoints', () => ({ postFleetMember: post, getCharacterFleet: fleetOf }));

import { sendFleetInvite } from './sendFleetInvite';

const op = { bossId: 1, fleetId: 7 };

beforeEach(() => vi.resetAllMocks());

describe('sendFleetInvite', () => {
  it('invites into the tracked fleet without reading it again', async () => {
    expect(await sendFleetInvite(op, 2)).toEqual({ ok: true });
    expect(post).toHaveBeenCalledExactlyOnceWith(1, 7, 2);
    expect(fleetOf).not.toHaveBeenCalled();
  });

  it('finds the fleet when the op has none, or a new one was formed since', async () => {
    fleetOf.mockResolvedValue({ data: { fleet_id: 8 } });
    expect(await sendFleetInvite({ ...op, fleetId: null }, 2)).toEqual({ ok: true });
    expect(post).toHaveBeenLastCalledWith(1, 8, 2);
    post.mockReset().mockRejectedValueOnce(new EsiError(404, 'gone'));
    expect(await sendFleetInvite(op, 2)).toEqual({ ok: true });
    expect(post.mock.calls).toEqual([
      [1, 7, 2],
      [1, 8, 2],
    ]);
  });

  it('says so when the boss is in no fleet', async () => {
    fleetOf.mockRejectedValue(new EsiError(404, 'not in a fleet'));
    expect(await sendFleetInvite({ ...op, fleetId: null }, 2)).toEqual({
      ok: false,
      failure: { kind: 'no-fleet' },
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('keeps EVE’s own words for a refusal', async () => {
    post.mockRejectedValue(new EsiError(520, 'Character is offline'));
    expect(await sendFleetInvite(op, 2)).toEqual({
      ok: false,
      failure: { kind: 'refused', message: 'Character is offline' },
    });
  });

  it('tells a request that never left from one with no answer', async () => {
    post.mockRejectedValueOnce(new EsiOfflineError());
    expect(await sendFleetInvite(op, 2)).toEqual({ ok: false, failure: { kind: 'offline' } });
    post.mockRejectedValueOnce(new EsiTimeoutError(30_000, true));
    expect(await sendFleetInvite(op, 2)).toEqual({ ok: false, failure: { kind: 'unconfirmed' } });
  });

  it('asks for the permission when the saved login lacks it', async () => {
    post.mockRejectedValue(new EsiError(403, 'forbidden'));
    expect(await sendFleetInvite(op, 2)).toEqual({
      ok: false,
      failure: { kind: 'needs-permission' },
    });
  });
});
