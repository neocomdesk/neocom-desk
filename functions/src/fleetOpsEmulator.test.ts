import { afterAll, beforeEach, expect, it } from 'vitest';
import type { Caller } from './actorAuth.js';
import { sweepFleetOps, deleteFleetOpsOfAudience } from './fleetOpsDocs.js';
import { parsePublishInput, type SharedAttendance, type SharedShip } from './fleetOps.js';
import {
  closeFleetOp,
  listFleetOps,
  manageFleetEntry,
  publishFleetOp,
  purgeOwnFleetOps,
  readLinkFleetOp,
  setFleetEntry,
  setFleetReadiness,
  uploadFleetAttendance,
  type FleetDeps,
  type FleetViewer,
} from './fleetOpsStore.js';
import {
  INVITE_PENDING_MS,
  INVITE_PUSH_CAP,
  INVITE_PUSH_GAP_MS,
  recordFleetInvite,
} from './fleetInvite.js';
import { DAY_MS } from './timeConstants.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';

const T0 = Date.parse('2026-12-13T12:00:00Z');
const OP = '0f8fad5b-d9cb-469f-a165-70867728950e';
const CORP = 98000001;

let now = T0;
const corps = new Map<number, number>([
  [1, CORP],
  [2, CORP],
  [3, 98000002],
  [4, CORP],
]);
const officers = new Set<number>([4]);

const deps = (): FleetDeps => ({
  db,
  now: () => now,
  affiliations: async (ids) =>
    new Map(ids.map((id) => [id, { corporationId: corps.get(id) ?? 1000001, allianceId: null }])),
  characterNames: async (ids) => new Map(ids.map((id) => [id, `Pilot ${id}`])),
  isOfficer: async (viewer) => officers.has(viewer.characterId),
});

const caller = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const viewer = (id: number): FleetViewer => ({ ...caller(id), characterId: id });

const header = (over: Record<string, unknown> = {}) =>
  parsePublishInput({
    opId: OP,
    create: true,
    header: {
      name: 'Home defence',
      type: 'combat',
      audience: { kind: 'corp', id: String(CORP), name: 'Corp' },
      startsAt: T0,
      formUp: '',
      briefing: 'secret',
      calendarEventId: null,
      fits: [],
      takesSignUps: true,
      hasWaitlist: true,
      pilotLimit: 256,
      bossId: 1,
      fleetId: null,
      startedAt: null,
      endedAt: null,
      ...over,
    },
  }).header;

const stored = async () => (await db.doc(`fleetOps/${OP}`).get()).data()!;

const publish = async (
  by = 1,
  over: Record<string, unknown> = {},
  create = true,
  base?: number | null
) =>
  publishFleetOp(deps(), caller(by), {
    opId: OP,
    create,
    base: base === undefined ? (create ? null : (await stored()).headerStamp) : base,
    header: header(over),
  });

const ship: SharedShip = {
  role: 'dps',
  shipTypeId: 587,
  fitId: null,
  eft: null,
  skills: { missing: [], canFlyFitIds: [] },
  answer: 'coming',
};

const signUp = (id: number) =>
  setFleetEntry(deps(), caller(id), { opId: OP, list: 'signup', entry: ship });

const reading = (ids: number[], at: number): SharedAttendance => ({
  pilots: ids.map((characterId) => ({
    characterId,
    spans: [{ from: T0, to: at, shipTypeId: 587, systemId: 30000142 }],
  })),
  lastReadAt: at,
  gaps: [],
});

const upload = (by: number, ids: number[], at = now) =>
  uploadFleetAttendance(deps(), caller(by), { opId: OP, fleetId: 7, attendance: reading(ids, at) });

const list = async (id: number, have = new Map<string, number>()) =>
  listFleetOps(deps(), [viewer(id)], have);

emulatorSuite('fleet ops store', () => {
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
  });
  afterAll(clearEmulator);

  it('lets only the creator write the header, and only from inside the audience', async () => {
    await expect(publish(3)).rejects.toThrow('audience');
    await publish();
    await expect(publish(2)).rejects.toThrow('not yours');
    await expect(
      publish(1, { audience: { kind: 'link', id: null, name: '' } }, false)
    ).rejects.toThrow('keeps its audience');
  });

  it('lists an op to its audience and hides it from everyone else', async () => {
    await publish();
    await signUp(2);
    const member = await list(2);
    expect(member.ops.map((o) => o.id)).toEqual([OP]);
    expect(member.ops[0].attendanceFull).toBe(false);
    expect((await list(3)).ops).toEqual([]);
    expect((await list(4)).ops[0].attendanceFull).toBe(true);
    const updatedAt = member.ops[0].updatedAt;
    expect((await list(2, new Map([[OP, updatedAt]]))).unchanged).toEqual([OP]);
  });

  it('signs up only the caller, and lets only a manager change another entry', async () => {
    await publish();
    await expect(signUp(3)).rejects.toThrow('not found');
    await signUp(2);
    const own = (await list(1)).ops[0].signUps;
    expect(own.map((s) => [s.characterId, s.name])).toEqual([[2, 'Pilot 2']]);
    await expect(
      manageFleetEntry(deps(), caller(4), {
        opId: OP,
        list: 'signup',
        characterId: 2,
        change: { kind: 'remove' },
      })
    ).rejects.toThrow('not yours');
    await manageFleetEntry(deps(), caller(1), {
      opId: OP,
      list: 'signup',
      characterId: 2,
      change: { kind: 'remove' },
    });
    expect((await list(1)).ops[0].signUps).toEqual([]);
  });

  it('takes attendance from the boss only and shows the live roster to pilots in it', async () => {
    await publish(1, { startedAt: T0 });
    await expect(upload(2, [2])).rejects.toThrow('not yours');
    now = T0 + 60_000;
    await upload(1, [1, 3]);
    const guest = (await list(3)).ops[0];
    expect(guest.attendance!.pilots.map((p) => p.characterId)).toEqual([1, 3]);
    expect(guest.signUps).toEqual([]);
    const member = (await list(2)).ops[0];
    expect(member.attendance!.pilots).toEqual([]);
    await expect(upload(1, [1], T0 + 30_000)).resolves.toEqual({ stored: false });
  });

  it('shows a link visitor the op and their own entry, nothing else', async () => {
    await publish(1, { audience: { kind: 'link', id: null, name: '' } });
    await signUp(2);
    await signUp(3);
    const anonymous = await readLinkFleetOp(deps(), null, OP);
    expect(anonymous.signUps).toEqual([]);
    const visitor = await readLinkFleetOp(deps(), caller(3), OP);
    expect(visitor.signUps.map((s) => s.characterId)).toEqual([3]);
    expect(visitor.attendance).toBeNull();
  });

  it('never answers a public read for a corp op', async () => {
    await publish();
    await expect(readLinkFleetOp(deps(), caller(3), OP)).rejects.toThrow('not found');
  });

  it('deletes a closed op and its attendance 30 days after the end', async () => {
    await publish(1, { startedAt: T0 });
    await upload(1, [1, 3]);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'end', at: T0 });
    await sweepFleetOps(db, T0 + 29 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(true);
    await sweepFleetOps(db, T0 + 30 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(false);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
  });

  it('ends a started op nobody has read for a day, then deletes it like any other', async () => {
    await publish(1, { startedAt: T0 });
    now = T0 + 60_000;
    await upload(1, [1, 3]);
    await sweepFleetOps(db, now + DAY_MS);
    expect((await stored()).endedAt).toBeNull();
    await sweepFleetOps(db, now + DAY_MS + 1);
    const ended = await stored();
    expect(ended).toMatchObject({ endedAt: T0 + 60_000, rosterIds: [] });
    expect(ended.headerStamp).toBe(ended.updatedAt);
    await sweepFleetOps(db, T0 + 31 * DAY_MS);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
  });

  it('takes no sign-up for an op left unread, before the sweep reaches it', async () => {
    await publish(1, { startedAt: T0 });
    now = T0 + DAY_MS + 1;
    await expect(signUp(2)).rejects.toThrow('over');
  });

  it('never lets a close time delete the op early', async () => {
    await publish(1, { startedAt: T0, bossId: 2 });
    now = T0 + 3_600_000;
    await closeFleetOp(deps(), caller(2), { opId: OP, change: 'end', at: 0 });
    expect(await stored()).toMatchObject({ endedAt: T0, sweepAt: T0 + 30 * DAY_MS });
  });

  it('forgets the fleet when an op is reopened', async () => {
    await publish(1, { startedAt: T0 });
    await upload(1, [1]);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'end', at: T0 });
    now = T0 + 3 * DAY_MS;
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'reopen', at: 0 });
    expect(await stored()).toMatchObject({
      fleetId: null,
      endedAt: null,
      sweepAt: now + DAY_MS,
    });
  });

  it('refuses a publish made over a header it never saw', async () => {
    const first = await publish();
    expect(first.headerStamp).toBe((await stored()).headerStamp);
    const second = await publish(1, { briefing: 'new' }, false, first.headerStamp);
    await expect(publish(1, {}, false, first.headerStamp)).rejects.toMatchObject({
      details: { reason: 'stale' },
    });
    await expect(publish(1, {}, false, second.headerStamp)).resolves.toBeDefined();
  });

  it('accepts the largest attendance a fleet can upload', async () => {
    await publish(1, { startedAt: T0 });
    const spans = Array.from({ length: 48 }, (_, i) => ({
      from: T0 + i,
      to: T0 + i,
      shipTypeId: 587,
      systemId: 30000142,
    }));
    const pilots = Array.from({ length: 250 }, (_, i) => ({
      characterId: 90_000_000 + i,
      spans,
    }));
    await uploadFleetAttendance(deps(), caller(1), {
      opId: OP,
      fleetId: null,
      attendance: {
        pilots,
        lastReadAt: T0,
        gaps: Array.from({ length: 500 }, () => ({ from: T0, to: T0 })),
      },
    });
    expect((await db.doc(`fleetOps/${OP}/attendance/record`).get()).exists).toBe(true);
  });

  it('starts an op from the first reading of a boss on another device', async () => {
    await publish(1, { bossId: 2 });
    now = T0 + 60_000;
    await upload(2, [2]);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('startedAt')).toBe(T0);
    await publish(1, { bossId: 2 }, false);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('startedAt')).toBe(T0);
  });

  it('refuses a sold creator Character the old owner’s ops', async () => {
    await publish(1, { audience: { kind: 'link', id: null, name: '' }, startedAt: T0 });
    const sold: Caller = { uid: 'char:1', ownerHash: 'new' };
    await expect(
      uploadFleetAttendance(deps(), sold, {
        opId: OP,
        fleetId: null,
        attendance: reading([1], T0),
      })
    ).rejects.toThrow('not yours');
  });

  it('leaves a tombstone on delete, so other devices drop their copy', async () => {
    await publish();
    await signUp(2);
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'delete', at: T0 });
    expect((await list(2)).deleted).toEqual([OP]);
    expect((await db.doc(`fleetOps/${OP}`).get()).get('briefing')).toBe('');
    expect((await db.collection(`fleetOps/${OP}/signups`).get()).size).toBe(0);
    await expect(publish(1, {}, false, 1)).rejects.toThrow('deleted');
  });

  it('lets only the creator share a deleted op again', async () => {
    await publish();
    await closeFleetOp(deps(), caller(1), { opId: OP, change: 'delete', at: T0 });
    await expect(publish(2)).rejects.toThrow('not yours');
    await publish(1, {}, true);
    expect((await list(2)).ops.map((o) => o.id)).toEqual([OP]);
    expect((await stored()).deletedAt).toBeNull();
  });

  it('removes only the current owner’s link and alliance ops on delete-all', async () => {
    await publish();
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'h1')).toBe(0);
    await deleteFleetOpsOfAudience(db, `corp:${CORP}`);
    expect((await db.doc(`fleetOps/${OP}`).get()).exists).toBe(false);
    await publish(1, { audience: { kind: 'link', id: null, name: '' } });
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'sold')).toBe(0);
    expect(await purgeOwnFleetOps(db, 'char:1', now, 'h1')).toBe(1);
    expect((await list(1)).deleted).toEqual([OP]);
  });
});

emulatorSuite('fleet readiness', () => {
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    await publish();
  });

  const report = (id: number, shipTypeId = ship.shipTypeId) =>
    setFleetReadiness(deps(), caller(id), {
      opId: OP,
      shipTypeId,
      fitId: ship.fitId,
      eft: ship.eft,
      readiness: { ready: true, assetsAt: T0 },
    });
  const entry = async (id: number) => (await db.doc(`fleetOps/${OP}/signups/${id}`).get()).data();

  it('never creates a sign-up', async () => {
    await report(2);
    expect(await entry(2)).toBeUndefined();
  });

  it('changes only the readiness of an existing sign-up', async () => {
    await signUp(2);
    const before = await entry(2);
    await report(2);
    expect(await entry(2)).toEqual({ ...before, readiness: { ready: true, assetsAt: T0 } });
  });

  it('drops a status for a ship that is no longer signed up', async () => {
    await signUp(2);
    await report(2, ship.shipTypeId + 1);
    expect(await entry(2)).not.toHaveProperty('readiness');
  });
});

emulatorSuite('fleet invites', () => {
  const sent: Record<string, string>[] = [];
  let failing = false;
  const push = {
    send: async ({ data }: { data: Record<string, string> }) => {
      if (failing) throw new Error('fcm down');
      sent.push(data);
      return 'id';
    },
  };
  const invite = (by: number, characterId: number) =>
    recordFleetInvite({ ...deps(), push }, caller(by), { opId: OP, characterId });
  const queue = (id: number) => {
    const waiting = { ...ship };
    delete waiting.answer;
    return setFleetEntry(deps(), caller(id), { opId: OP, list: 'waitlist', entry: waiting });
  };
  const invitedAt = async (listName: string, id: number) =>
    (await db.doc(`fleetOps/${OP}/${listName}/${id}`).get()).get('invitedAt');
  const quiet = (start: string, end: string) =>
    db
      .doc('deviceRegistrations/d1')
      .update({ quietHours: { start, end, timeZone: 'UTC', allowAttacks: false } });

  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    sent.length = 0;
    failing = false;
    await publish(1, { startedAt: T0 });
    await db.doc('deviceRegistrations/d1').set({
      characterIds: [2, 4],
      fcmToken: 'tok',
      serverEventsByCharacter: { 2: ['fleetInviteSent'], 4: ['fleetInviteSent'] },
    });
  });

  it('records the invite and pushes it to the waitlisted pilot', async () => {
    await queue(2);
    await expect(invite(1, 2)).resolves.toEqual({ invitedAt: T0 });
    expect(await invitedAt('waitlist', 2)).toBe(T0);
    expect(sent.map((data) => [data.eventId, data.characterId, data.title])).toEqual([
      ['fleetInviteSent', '2', 'Waitlist invite sent'],
    ]);
  });

  it('words a sign-up invite as a fleet invite', async () => {
    await signUp(2);
    await invite(1, 2);
    expect(sent[0]!.title).toBe('Fleet invite sent');
  });

  it('refuses a caller who does not run the op, and a pilot who is not on it', async () => {
    await signUp(2);
    await expect(invite(4, 2)).rejects.toThrow('not yours');
    await expect(invite(2, 2)).rejects.toThrow('not yours');
    await expect(invite(1, 4)).rejects.toThrow('not on this Fleet Op');
    expect(sent).toEqual([]);
  });

  it('takes the boss, not a creator who handed the fleet over', async () => {
    await signUp(2);
    await publish(1, { startedAt: T0, bossId: 3 }, false);
    await expect(invite(1, 2)).rejects.toThrow('not yours');
    await expect(invite(3, 2)).resolves.toEqual({ invitedAt: T0 });
  });

  it('takes a boss whose start has not reached the server, but no finished op', async () => {
    await signUp(2);
    await publish(1, { startedAt: null }, false);
    await expect(invite(1, 2)).resolves.toEqual({ invitedAt: T0 });
    await publish(1, { startedAt: T0, endedAt: T0 }, false);
    await expect(invite(1, 2)).rejects.toThrow('is over');
  });

  it('pushes again only once the gap has passed, and never more than the cap', async () => {
    await signUp(2);
    await invite(1, 2);
    now = T0 + INVITE_PUSH_GAP_MS - 1;
    await expect(invite(1, 2)).resolves.toEqual({ invitedAt: now });
    expect(sent).toHaveLength(1);
    for (let i = 1; i <= INVITE_PUSH_CAP + 1; i += 1) {
      now = T0 + i * INVITE_PUSH_GAP_MS;
      await invite(1, 2);
    }
    expect(sent).toHaveLength(INVITE_PUSH_CAP);
    await setFleetEntry(deps(), caller(2), { opId: OP, list: 'signup', entry: null });
    await signUp(2);
    now += INVITE_PUSH_GAP_MS;
    await invite(1, 2);
    expect(sent).toHaveLength(INVITE_PUSH_CAP);
  });

  it('comes through Quiet time only the first time', async () => {
    await quiet('00:00', '23:59');
    await signUp(2);
    await invite(1, 2);
    expect(sent).toHaveLength(1);
    now = T0 + INVITE_PUSH_GAP_MS;
    await invite(1, 2);
    expect(sent).toHaveLength(1);
    await quiet('01:00', '02:00');
    now = T0 + 2 * INVITE_PUSH_GAP_MS;
    await invite(1, 2);
    expect(sent).toHaveLength(2);
  });

  it('does not push a pilot who is already in the fleet', async () => {
    await signUp(2);
    await db.doc(`fleetOps/${OP}`).update({ rosterIds: [2] });
    await expect(invite(1, 2)).resolves.toEqual({ invitedAt: T0 });
    expect(sent).toEqual([]);
  });

  it('says a push failed, and lets the next press send it, still through Quiet time', async () => {
    await quiet('00:00', '23:59');
    await signUp(2);
    failing = true;
    await expect(invite(1, 2)).rejects.toMatchObject({ details: { reason: 'push-failed' } });
    expect(await invitedAt('signups', 2)).toBe(T0);
    failing = false;
    now = T0 + 1000;
    await invite(1, 2);
    expect(sent).toHaveLength(1);
  });

  it('pushes on a retry when the first call died before its push', async () => {
    await signUp(2);
    await db.doc(`fleetOps/${OP}/invites/2`).set({ at: T0, pushes: 1, pending: true });
    now = T0 + 1000;
    await expect(invite(1, 2)).rejects.toMatchObject({ details: { reason: 'push-pending' } });
    expect(sent).toEqual([]);
    now = T0 + INVITE_PENDING_MS;
    await invite(1, 2);
    expect(sent).toHaveLength(1);
  });

  it('survives the pilot changing ship, and only they and the managers see it', async () => {
    await signUp(2);
    await invite(1, 2);
    await signUp(2);
    officers.delete(4);
    const seenBy = async (id: number) => (await list(id)).ops[0]!.signUps[0]!.invitedAt;
    expect(await seenBy(1)).toBe(T0);
    expect(await seenBy(2)).toBe(T0);
    expect(await seenBy(4)).toBeUndefined();
    officers.add(4);
  });
});

emulatorSuite('when an op was posted', () => {
  const view = async () => (await list(2)).ops[0]!;

  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    await publish(1);
  });

  it('is its first publish, whatever is edited or started later', async () => {
    now = T0 + DAY_MS;
    await publish(1, { name: 'Renamed', startedAt: now }, false);
    const seen = await view();
    expect(seen.headerStamp).toBe(now);
    expect(seen.postedAt).toBe(T0);
  });

  it('stays unknown for an op stored before the field existed', async () => {
    const stored = (await db.doc(`fleetOps/${OP}`).get()).data()!;
    delete stored.postedAt;
    await db.doc(`fleetOps/${OP}`).set(stored);
    now = T0 + DAY_MS;
    await publish(1, { name: 'Renamed' }, false);
    expect((await view()).postedAt).toBeUndefined();
  });

  it('is told apart from the time of the list itself', async () => {
    now = T0 + 5;
    expect((await list(2)).listedAt).toBe(T0 + 5);
  });
});
