import type { Caller } from './actorAuth.js';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { parseBookCall } from './corpTaxBook.js';
import { ROLES_SCOPE, type CorpIdentity } from './corpTaxBookEsi.js';
import { type EsiKillmail, type SrpKillmailSource, type ZkillRecord } from './srpKillmail.js';
import { installRef } from './discordInstallStore.js';
import {
  listDetectedLosses,
  parseReportedLosses,
  reportLosses,
  type ReportDeps,
} from './detectedLosses.js';
import type { KillmailFacts, ZkillRef } from './discordOfficerFeed.js';

const CORP = 98000001;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const T0 = Date.parse('2026-10-23T12:00:00Z');
const HASH = 'b'.repeat(40);
const posts: { ref: ZkillRef; facts: KillmailFacts }[] = [];
const HULL = 587;
const GROUP = 25;

let now = T0;
const affiliations = new Map<number, number>();
const killmails = new Map<number, EsiKillmail>();
let zkill: (id: number) => Promise<ZkillRecord>;

const source: SrpKillmailSource = {
  zkill: (id) => zkill(id),
  killmail: async (id) => {
    const km = killmails.get(id);
    if (!km)
      throw new HttpsError('not-found', 'No such killmail', { reason: 'killmail-not-found' });
    return km;
  },
  shipGroupId: async () => GROUP,
  jitaValue: async () => null,
};

const deps = (): ReportDeps => ({
  db,
  now: () => now,
  verifyToken: async (token) => {
    const id = Number(/^tok-(\d+)$/.exec(token)?.[1]);
    if (!id) throw new Error('bad token');
    return {
      characterId: id,
      ownerHash: `h${id}`,
      name: `Pilot ${id}`,
      scopes: [ROLES_SCOPE],
      clientId: 'c',
    };
  },
  readIdentity: async (): Promise<CorpIdentity> => ({
    corporationId: CORP,
    ceoId: 1,
    roles: ['Director'],
  }),
  lookupCorporation: async (characterId) => {
    const corp = affiliations.get(characterId);
    if (corp === undefined) throw new Error('no affiliation');
    return corp;
  },
  killmails: source,
  lossPost: async (_corporationId, ref, facts) => {
    posts.push({ ref, facts });
  },
  push: { send: async () => 'sent' },
});

const DIRECTOR = 2;
const PILOT = 5;
const OTHER_PILOT = 7;
const who = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const call = (id: number) => parseBookCall({ corporationId: CORP, accessToken: `tok-${id}` });
async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(HttpsError);
    return String(((err as HttpsError).details as { reason?: string } | undefined)?.reason);
  }
  throw new Error('expected the call to fail');
}

const report = (ids: number[], pilot = PILOT) =>
  reportLosses(
    deps(),
    who(pilot),
    call(pilot),
    parseReportedLosses({ losses: ids.map((killmailId) => ({ killmailId, hash: HASH })) })
  );

const corp = () => db.collection('corps').doc(String(CORP));
const stored = async (id: number) =>
  (await corp().collection('detectedLosses').doc(String(id)).get()).data();

function loss(
  id: number,
  over: Partial<EsiKillmail> = {},
  victim: Partial<EsiKillmail['victim']> = {}
) {
  killmails.set(id, {
    killmailId: id,
    killedAt: T0 - 2 * HOUR,
    solarSystemId: 30000142,
    victim: { characterId: PILOT, corporationId: CORP, shipTypeId: HULL, items: [], ...victim },
    ...over,
  });
}

emulatorSuite('reportLosses (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    posts.length = 0;
    zkill = async () => ({ hash: HASH, totalValue: 20_000_000 });
    affiliations.clear();
    killmails.clear();
    for (const id of [DIRECTOR, PILOT, OTHER_PILOT]) affiliations.set(id, CORP);
    await installRef(db, CORP).set({ guildId: '1', applicationId: '2' });
    loss(1001);
  });

  it('records the loss from ESI and posts it once', async () => {
    expect(await report([1001])).toEqual({ recorded: 1 });
    expect(await stored(1001)).toMatchObject({
      killmailId: 1001,
      hash: HASH,
      victimCharacterId: PILOT,
      hullTypeId: HULL,
      solarSystemId: 30000142,
      killedAt: T0 - 2 * HOUR,
      value: 20_000_000,
      source: 'member',
    });
    expect(posts).toHaveLength(1);
    expect(await report([1001])).toEqual({ recorded: 0 });
    expect(posts).toHaveLength(1);
  });

  it('records an older loss without posting it to Discord', async () => {
    loss(1006, { killedAt: T0 - 3 * DAY });
    expect(await report([1006])).toEqual({ recorded: 1 });
    expect(await stored(1006)).toBeDefined();
    expect(posts).toHaveLength(0);
  });

  it('counts every killmail read against the throttle and collapses repeated ids', async () => {
    const ids = Array.from({ length: 20 }, (_, i) => 2000 + i);
    for (const id of ids) loss(id);
    expect(await report(ids)).toEqual({ recorded: 20 });
    loss(3000);
    await expect(report([3000])).rejects.toBeInstanceOf(HttpsError);
    const doubled = parseReportedLosses({
      losses: [1, 1, 2].map((killmailId) => ({ killmailId, hash: HASH })),
    });
    expect(doubled.map((l) => l.killmailId)).toEqual([1, 2]);
  });

  it('ignores a loss that is not the caller, another corporation, or too old', async () => {
    loss(1002, {}, { characterId: OTHER_PILOT });
    loss(1003, {}, { corporationId: CORP + 1 });
    loss(1004, { killedAt: T0 - 40 * DAY });
    expect(await report([1002, 1003, 1004, 9999])).toEqual({ recorded: 0 });
    expect((await corp().collection('detectedLosses').get()).size).toBe(0);
    expect(posts).toHaveLength(0);
  });

  it('records nothing for a corporation without the Discord bot, and needs no SRP', async () => {
    await installRef(db, CORP).delete();
    expect(await report([1001])).toEqual({ recorded: 0 });
    expect(await stored(1001)).toBeUndefined();
  });

  it('refuses a caller outside the corporation and malformed lists', async () => {
    affiliations.set(PILOT, CORP + 1);
    expect(await reason(report([1001]))).toBe('wrong-corp');
    expect(() => parseReportedLosses({ losses: [{ killmailId: 1, hash: 'nope' }] })).toThrow();
    expect(() =>
      parseReportedLosses({
        losses: Array.from({ length: 21 }, (_, i) => ({ killmailId: i + 1, hash: HASH })),
      })
    ).toThrow();
  });

  it('still records when the Discord post fails', async () => {
    const failing = { ...deps(), lossPost: async () => Promise.reject(new Error('discord down')) };
    const result = await reportLosses(
      failing,
      who(PILOT),
      call(PILOT),
      parseReportedLosses({ losses: [{ killmailId: 1001, hash: HASH }] })
    );
    expect(result).toEqual({ recorded: 1 });
    expect(await stored(1001)).toBeDefined();
  });

  it('lists the recorded losses newest first for an officer, with or without SRP, inside the window', async () => {
    loss(1010, { killedAt: T0 - 5 * HOUR });
    loss(1011, { killedAt: T0 - 29 * DAY });
    await report([1001, 1010, 1011]);
    await corp()
      .collection('detectedLosses')
      .doc('1012')
      .set({
        killmailId: 1012,
        hash: HASH,
        victimCharacterId: null,
        hullTypeId: HULL,
        solarSystemId: 1,
        killedAt: T0 - 35 * DAY,
        value: null,
      });
    const { losses, capped } = await listDetectedLosses(deps(), who(DIRECTOR), call(DIRECTOR));
    expect(losses.map((l) => l.killmailId)).toEqual([1001, 1010, 1011]);
    expect(losses[0]).toEqual({
      killmailId: 1001,
      hash: HASH,
      victimCharacterId: PILOT,
      hullTypeId: HULL,
      solarSystemId: 30000142,
      killedAt: T0 - 2 * HOUR,
      value: 20_000_000,
    });
    expect(capped).toBe(false);
  });
});
