import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { headerOf, type FleetOpRecord, type RemoteFleetOp } from '@/engine/fleets/sync';
import { opFixture, signUpFixture } from '@/engine/fleets/testOps';
import { seedCharacter } from '@/test/seed';

const callSignedIn = vi.fn();

vi.mock('@/lib/sleep', () => ({ sleep: async () => undefined }));
vi.mock('@/app/syncStatus', () => ({ isSyncConfigured: () => true }));
vi.mock('@/auth/session', () => ({ getValidAccessToken: async () => 'token' }));
vi.mock('@/sync/signedInCallable', () => ({
  callSignedIn: (...args: unknown[]) => callSignedIn(...args),
}));

import { lastPullFor, noteFleetDelete, pullFleets, pushFleets, reportInvite } from './fleetSync';

const audience = { kind: 'corp' as const, id: '98000001', name: 'Corp' };

const failure = (code: string, reason?: string) =>
  Object.assign(new Error(code), {
    code: `functions/${code}`,
    ...(reason ? { details: { reason } } : {}),
  });

const calls = (name: string) => callSignedIn.mock.calls.filter((call) => call[1] === name);

const stored = async () => (await db.fleetOps.get('op-1'))!;

const synced = (patch: Partial<FleetOpRecord> = {}): FleetOpRecord => {
  const op = opFixture({ audience, ...patch });
  return {
    ...op,
    server: {
      updatedAt: 5,
      headerStamp: 4,
      header: headerOf({ ...op, name: 'Op' }),
      signUps: [],
      waiting: [],
      lastReadAt: null,
    },
  };
};

beforeEach(async () => {
  callSignedIn.mockReset();
  await db.fleetOps.clear();
  await db.settings.clear();
  await seedCharacter(1);
});

describe('a refused first publish', () => {
  it('is recorded on the op and not repeated until the op changes', async () => {
    callSignedIn.mockRejectedValue(failure('invalid-argument'));
    await db.fleetOps.put(opFixture({ audience }));
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'publish', reason: 'invalid-argument' });
    await pushFleets();
    expect(calls('publishFleetOpCallable')).toHaveLength(1);

    callSignedIn.mockResolvedValue({ updatedAt: 9, headerStamp: 9 });
    await db.fleetOps.update('op-1', { name: 'Shorter' });
    await pushFleets();
    expect((await stored()).refusal).toBeUndefined();
    expect((await stored()).server?.headerStamp).toBe(9);
  });

  it('records the server’s reason and tries again', async () => {
    callSignedIn.mockRejectedValue(failure('resource-exhausted', 'too-many-ops'));
    await db.fleetOps.put(opFixture({ audience }));
    await pushFleets();
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'publish', reason: 'too-many-ops' });
    expect(calls('publishFleetOpCallable')).toHaveLength(2);
  });
});

describe('a refused attendance upload', () => {
  it('is final for that reading, even after a pull', async () => {
    callSignedIn.mockRejectedValue(failure('invalid-argument'));
    const attendance = { pilots: [], lastReadAt: 1000, gaps: [] };
    await db.fleetOps.put(synced({ startedAt: 1, attendance }));
    await pushFleets();
    expect((await stored()).refusal).toMatchObject({ of: 'attendance', lastReadAt: 1000 });
    const op = await stored();
    await db.fleetOps.put({ ...op, server: { ...op.server!, lastReadAt: null } });
    await pushFleets();
    expect(calls('uploadFleetAttendanceCallable')).toHaveLength(1);
  });
});

describe('publishing over a newer copy', () => {
  it('pulls, merges and publishes again on top of it', async () => {
    const remote: RemoteFleetOp = {
      ...headerOf(opFixture({ audience, briefing: 'from the other device' })),
      id: 'op-1',
      creatorId: 1,
      creatorName: 'Creator',
      bossName: 'Creator',
      updatedAt: 9,
      headerStamp: 8,
      signUps: [],
      waiting: [],
      attendance: null,
      attendanceFull: true,
    };
    callSignedIn.mockImplementation(async (_id, name, data: { base?: number }) => {
      if (name === 'listFleetOpsCallable') return { ops: [remote], deleted: [] };
      if (data.base !== 8) throw failure('failed-precondition', 'stale');
      return { updatedAt: 10, headerStamp: 10 };
    });
    await db.fleetOps.put(synced({ name: 'Renamed here' }));
    await pushFleets();
    expect(calls('publishFleetOpCallable').at(-1)?.[2]).toMatchObject({
      base: 8,
      header: { name: 'Renamed here', briefing: 'from the other device' },
    });
    expect(await stored()).toMatchObject({
      name: 'Renamed here',
      briefing: 'from the other device',
      server: { headerStamp: 10 },
    });
    expect((await stored()).refusal).toBeUndefined();
  });
});

describe('the last download', () => {
  it('is remembered at the server’s time, only when it worked, for the Characters it asked for', async () => {
    callSignedIn.mockRejectedValue(failure('unavailable'));
    await pullFleets(0);
    expect(await lastPullFor(1)).toBeNull();

    callSignedIn.mockResolvedValue({ ops: [], deleted: [] });
    await pullFleets(0);
    expect(await lastPullFor(1)).toBeNull();

    callSignedIn.mockResolvedValue({ listedAt: 1234, ops: [], deleted: [] });
    await pullFleets(0);
    expect(await lastPullFor(1)).toBe(1234);
    expect(await lastPullFor(2)).toBeNull();
  });
});

describe('recording an invite', () => {
  it('sends who was invited, never a fleet or token, and keeps the server’s time', async () => {
    callSignedIn.mockResolvedValue({ invitedAt: 77 });
    const signUps = [signUpFixture(2)];
    const op = synced({ signUps });
    await db.fleetOps.put({ ...op, server: { ...op.server!, signUps } });
    await expect(reportInvite('op-1', 1, 2)).resolves.toBe(true);
    expect(calls('recordFleetInviteCallable').map((call) => call[2])).toEqual([
      { opId: 'op-1', characterId: 2 },
    ]);
    expect((await stored()).server?.signUps[0]?.invitedAt).toBe(77);
  });

  const invited = async () => {
    const signUps = [signUpFixture(2)];
    const op = synced({ name: 'Op', signUps });
    await db.fleetOps.put({ ...op, server: { ...op.server!, signUps } });
  };

  it('tries again when the server was busy or the pop-up failed', async () => {
    await invited();
    callSignedIn
      .mockRejectedValueOnce(failure('unavailable'))
      .mockRejectedValueOnce(failure('unavailable', 'push-failed'))
      .mockResolvedValue({ invitedAt: 77 });
    await expect(reportInvite('op-1', 1, 2)).resolves.toBe(true);
    expect(calls('recordFleetInviteCallable')).toHaveLength(3);
  });

  it('gives up on a refusal, and after the last try, and says so', async () => {
    await invited();
    callSignedIn.mockRejectedValueOnce(failure('permission-denied', 'not-yours'));
    await expect(reportInvite('op-1', 1, 2)).resolves.toBe(false);
    expect(calls('recordFleetInviteCallable')).toHaveLength(1);
    callSignedIn.mockRejectedValue(failure('unavailable'));
    await expect(reportInvite('op-1', 1, 2)).resolves.toBe(false);
    expect(calls('recordFleetInviteCallable')).toHaveLength(4);
  });

  it('tries again when the op itself could not be sent yet', async () => {
    await db.fleetOps.put({
      ...synced({ name: 'Op', signUps: [signUpFixture(2)] }),
      server: undefined,
    });
    let sends = 0;
    callSignedIn.mockImplementation(async (_id: number, name: string) => {
      if (name === 'publishFleetOpCallable' && ++sends === 1) throw failure('unavailable');
      return { invitedAt: 77, headerStamp: 9 };
    });
    await expect(reportInvite('op-1', 1, 2)).resolves.toBe(true);
    expect(calls('recordFleetInviteCallable')).toHaveLength(1);
  });

  it('sends the start first, so the server knows the op is live', async () => {
    callSignedIn.mockResolvedValue({ invitedAt: 77, headerStamp: 9 });
    await db.fleetOps.put(synced({ name: 'Op', startedAt: 5, signUps: [signUpFixture(2)] }));
    const op = await stored();
    await db.fleetOps.put({
      ...op,
      server: { ...op.server!, header: { ...op.server!.header, startedAt: null } },
    });
    await reportInvite('op-1', 1, 2);
    const names = callSignedIn.mock.calls.map((call) => call[1]);
    expect(names.indexOf('publishFleetOpCallable')).toBeLessThan(
      names.indexOf('recordFleetInviteCallable')
    );
    expect(names).toContain('publishFleetOpCallable');
  });

  it('tells the server nothing about a Private op', async () => {
    await db.fleetOps.put(opFixture({ signUps: [signUpFixture(2)] }));
    await reportInvite('op-1', 1, 2);
    expect(callSignedIn).not.toHaveBeenCalled();
  });
});

describe('deleting an op', () => {
  const queued = async () => (await db.settings.get('fleetSync.deletes'))?.value;

  it('is sent for an op that was ever shared, even after it went private', async () => {
    await noteFleetDelete(synced({ audience: opFixture().audience }));
    expect(await queued()).toEqual([{ opId: 'op-1', characterId: 1 }]);
  });

  it('is not sent for an op that never left the device', async () => {
    await noteFleetDelete(opFixture());
    expect(await queued()).toBeUndefined();
  });
});
