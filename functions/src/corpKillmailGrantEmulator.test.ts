import { afterAll, beforeEach, expect, it } from 'vitest';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Caller } from './actorAuth.js';
import { SsoRefreshError } from './alertGrant.js';
import { decryptRefreshToken } from './alertGrantCrypto.js';
import { parseBookCall } from './corpTaxBook.js';
import { ROLES_SCOPE, type CorpIdentity } from './corpTaxBookEsi.js';
import {
  CORP_KILLMAIL_GRANTS_COLLECTION,
  KILLMAILS_PER_RUN,
  deleteCorpKillmailGrantsHeldBy,
  revokeCorpKillmailGrant,
  runCorpKillmails,
  saveCorpKillmailGrant,
  type CorpKillmailDeps,
} from './corpKillmailGrant.js';
import { CORP_KILLMAIL_SCOPES } from './corpSyncScopes.js';
import { type CorpKillmailList } from './corpKillmailEsi.js';
import { listDetectedLosses, recordDetectedLoss, reportLosses } from './detectedLosses.js';
import { installRef } from './discordInstallStore.js';
import type { EsiKillmail } from './srpKillmail.js';
import { getSrpStatus } from './srpStore.js';
import { clearEmulator, emulatorDb as db, emulatorSuite } from './testSupport/emulator.js';
import { DAY_MS, HOUR_MS } from './timeConstants.js';

const CORP = 98000001;
const OTHER_CORP = 98000002;
const T0 = Date.parse('2026-12-24T12:00:00Z');
const KEY = Buffer.alloc(32, 7);
const DIRECTOR = 1;
const OTHER_DIRECTOR = 2;
const ACCOUNTANT = 3;
const PILOT = 5;
const hashOf = (id: number) => id.toString(16).padStart(40, '0');

let now = T0;
let dead = false;
let ssoDown = false;
let scopes: string[] = [...CORP_KILLMAIL_SCOPES];
let list: CorpKillmailList;
let opened: number[] = [];
let failing = new Map<number, HttpsError>();
let generation = 0;
const revoked: string[] = [];
const identities = new Map<number, CorpIdentity>();
const killmails = new Map<number, EsiKillmail>();

const as = (...roles: string[]): CorpIdentity => ({ corporationId: CORP, ceoId: 99, roles });

const deps = (): CorpKillmailDeps => {
  const verify = async (token: string) => {
    const match = /^(at|tok)-(\d+)$/.exec(token);
    if (!match) throw new Error('bad token');
    const id = Number(match[2]);
    return {
      characterId: id,
      ownerHash: `h${id}`,
      name: `Pilot ${id}`,
      scopes: match[1] === 'at' ? scopes : [ROLES_SCOPE],
      clientId: 'client-1',
    };
  };
  return {
    db,
    now: () => now,
    key: () => KEY,
    invalidGrantRecheckMs: 0,
    verify,
    verifyToken: verify,
    refresh: async (_client, token) => {
      if (ssoDown) throw new SsoRefreshError(503, false);
      const id = /^rt-(\d+)-/.exec(token)?.[1];
      if (!id || dead) throw new SsoRefreshError(400, true);
      generation += 1;
      return { accessToken: `at-${id}`, refreshToken: `rt-${id}-${generation}` };
    },
    revoke: async (_client, token) => {
      revoked.push(token);
    },
    readIdentity: async (id) => identities.get(id)!,
    lookupCorporation: async (id) => identities.get(id)!.corporationId,
    listKillmails: async () => list,
    killmails: {
      zkill: async () => ({ hash: null, totalValue: 5_000_000 }),
      killmail: async (id) => {
        opened.push(id);
        const failure = failing.get(id);
        if (failure) throw failure;
        return killmails.get(id)!;
      },
      shipGroupId: async () => 25,
      jitaValue: async () => null,
    },
    sleep: async () => undefined,
    log: () => undefined,
  };
};

const who = (id: number): Caller => ({ uid: `char:${id}`, ownerHash: `h${id}` });
const call = (id: number) => parseBookCall({ corporationId: CORP, accessToken: `tok-${id}` });
const save = (id = DIRECTOR) =>
  saveCorpKillmailGrant(deps(), who(id), {
    corporationId: CORP,
    accessToken: `at-${id}`,
    refreshToken: `rt-${id}-0`,
  });
const grant = async () =>
  (await db.collection(CORP_KILLMAIL_GRANTS_COLLECTION).doc(String(CORP)).get()).data();
const losses = async () =>
  (await db.collection('corps').doc(String(CORP)).collection('detectedLosses').get()).docs
    .map((d) => Number(d.id))
    .sort((a, b) => a - b);
const audit = async () =>
  (await db.collection('corps').doc(String(CORP)).collection('srpAudit').get()).docs.map(
    (d) => d.data().action as string
  );
const source = async (id = ACCOUNTANT) =>
  (await listDetectedLosses(deps(), who(id), call(id))).killmailSource;

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    expect(err).toBeInstanceOf(HttpsError);
    return String(((err as HttpsError).details as { reason?: string } | undefined)?.reason);
  }
  throw new Error('expected the call to fail');
}

function killmail(id: number, victimCorp = CORP, killedAt = T0 - HOUR_MS) {
  killmails.set(id, {
    killmailId: id,
    killedAt,
    solarSystemId: 30000142,
    victim: { characterId: PILOT, corporationId: victimCorp, shipTypeId: 587, items: [] },
  });
  if (list.kind === 'ok') list.killmails.push({ killmailId: id, hash: hashOf(id) });
}

emulatorSuite('corporation killmail grant (emulator)', () => {
  afterAll(clearEmulator);
  beforeEach(async () => {
    await clearEmulator();
    now = T0;
    dead = false;
    ssoDown = false;
    scopes = [...CORP_KILLMAIL_SCOPES];
    list = { kind: 'ok', killmails: [] };
    opened = [];
    failing = new Map();
    generation = 0;
    revoked.length = 0;
    killmails.clear();
    identities.clear();
    identities.set(DIRECTOR, as('Director'));
    identities.set(OTHER_DIRECTOR, as('Director'));
    identities.set(ACCOUNTANT, as('Accountant'));
    identities.set(PILOT, as());
  });

  it('stores the rotated token encrypted under its own purpose and audits it', async () => {
    await save();
    const held = (await grant())!;
    expect(JSON.stringify(held)).not.toContain('rt-');
    expect(
      decryptRefreshToken(held.encryptedRefreshToken, DIRECTOR, KEY, 'corpKillmailGrant')
    ).toBe('rt-1-1');
    expect(() =>
      decryptRefreshToken(held.encryptedRefreshToken, DIRECTOR, KEY, 'corpSyncGrant')
    ).toThrow();
    expect(await audit()).toEqual(['killmailsOn']);
  });

  it('refuses an Accountant, wrong scopes, another Character and another corporation', async () => {
    expect(await reason(save(ACCOUNTANT))).toBe('not-a-director');
    scopes = [...CORP_KILLMAIL_SCOPES, 'esi-mail.read_mail.v1'];
    expect(await reason(save())).toBe('wrong-scopes');
    scopes = [...CORP_KILLMAIL_SCOPES];
    expect(
      await reason(
        saveCorpKillmailGrant(deps(), who(PILOT), {
          corporationId: CORP,
          accessToken: 'at-1',
          refreshToken: 'rt-1-0',
        })
      )
    ).toBe('token-mismatch');
    identities.set(DIRECTOR, { ...as('Director'), corporationId: OTHER_CORP });
    expect(await reason(save())).toBe('wrong-corp');
    expect(await grant()).toBeUndefined();
  });

  it('keeps one holder: a second Director replaces the first and revokes that token', async () => {
    await save();
    await save(OTHER_DIRECTOR);
    expect((await grant())!.characterId).toBe(OTHER_DIRECTOR);
    expect(revoked).toEqual(['rt-1-1']);
  });

  it('turns off for the holder without a role check, for any Director, and for nobody else', async () => {
    await save();
    expect(await reason(revokeCorpKillmailGrant(deps(), who(ACCOUNTANT), call(ACCOUNTANT)))).toBe(
      'role-required'
    );
    await revokeCorpKillmailGrant(deps(), who(OTHER_DIRECTOR), call(OTHER_DIRECTOR));
    expect(await grant()).toBeUndefined();
    expect(revoked).toEqual(['rt-1-1']);
    await save();
    identities.set(DIRECTOR, as());
    await revokeCorpKillmailGrant(deps(), who(DIRECTOR), { corporationId: CORP });
    expect(await grant()).toBeUndefined();
    expect((await audit()).sort()).toEqual([
      'killmailsOff',
      'killmailsOff',
      'killmailsOn',
      'killmailsOn',
    ]);
  });

  it('records losses only, inside 30 days, once, and opens each killmail once', async () => {
    killmail(103);
    killmail(102, OTHER_CORP);
    killmail(101, CORP, T0 - 2 * DAY_MS);
    killmail(100, CORP, T0 - 31 * DAY_MS);
    killmail(99, CORP, T0 - 32 * DAY_MS);
    await save();
    await recordDetectedLoss(db, CORP, {
      killmailId: 103,
      hash: hashOf(103),
      victimCharacterId: PILOT,
      hullTypeId: 587,
      solarSystemId: 1,
      killedAt: T0 - HOUR_MS,
      value: 1,
      source: 'zkillboard',
      detectedAt: T0,
    });
    await runCorpKillmails(deps());
    expect(await losses()).toEqual([101, 103]);
    const stored = db.collection('corps').doc(String(CORP)).collection('detectedLosses');
    expect((await stored.doc('103').get()).get('source')).toBe('zkillboard');
    expect((await stored.doc('101').get()).data()).toMatchObject({
      source: 'corporation',
      value: 5_000_000,
      victimCharacterId: PILOT,
    });
    expect(opened).toEqual([102, 101, 100]);
    killmail(104);
    opened = [];
    await runCorpKillmails(deps());
    expect(opened).toEqual([104]);
    expect(await losses()).toEqual([101, 103, 104]);
  });

  it('stops at the per-run cap, then goes on with new killmails before old ones', async () => {
    for (let id = 1000; id < 1000 + KILLMAILS_PER_RUN + 5; id += 1) killmail(id);
    await save();
    await runCorpKillmails(deps());
    expect(await losses()).toHaveLength(KILLMAILS_PER_RUN);
    expect(await losses()).not.toContain(1000);
    killmail(5000);
    opened = [];
    await runCorpKillmails(deps());
    expect(opened).toEqual([5000, 1004, 1003, 1002, 1001, 1000]);
  });

  it('retries a killmail ESI could not serve, and gives up on it after a few runs', async () => {
    killmail(200);
    killmail(201);
    await save();
    failing.set(201, new HttpsError('unavailable', 'down', { reason: 'esi-error' }));
    await runCorpKillmails(deps());
    expect(await losses()).toEqual([]);
    for (let i = 0; i < 3; i += 1) await runCorpKillmails(deps());
    expect(await losses()).toEqual([200]);
    failing.clear();
    killmail(202);
    failing.set(202, new HttpsError('not-found', 'gone', { reason: 'killmail-not-found' }));
    killmail(203);
    await runCorpKillmails(deps());
    expect(await losses()).toEqual([200, 203]);
  });

  it.each([
    ['role-lost', () => identities.set(DIRECTOR, as('Accountant'))],
    ['left-corp', () => identities.set(DIRECTOR, { ...as(), corporationId: OTHER_CORP })],
    ['token-revoked', () => (dead = true)],
  ])('stops and says %s, with the token gone', async (why, breakIt) => {
    killmail(300);
    await save();
    await breakIt();
    await runCorpKillmails(deps());
    const held = (await grant())!;
    expect(held).toMatchObject({ status: 'stopped', stoppedReason: why, characterId: DIRECTOR });
    expect(held).not.toHaveProperty('encryptedRefreshToken');
    expect(revoked).toHaveLength(why === 'token-revoked' ? 0 : 1);
    expect(await losses()).toEqual([]);
    expect(await audit()).toContain('killmailsStopped');
    dead = false;
    expect(await runCorpKillmails(deps())).toMatchObject({ grants: 0 });
  });

  it('skips a run when SSO is down, and stops only when ESI refuses twice in a row', async () => {
    await save();
    ssoDown = true;
    await runCorpKillmails(deps());
    expect((await grant())!.status).toBe('active');
    ssoDown = false;
    list = { kind: 'refused' };
    await runCorpKillmails(deps());
    expect((await grant())!.status).toBe('active');
    list = { kind: 'ok', killmails: [] };
    await runCorpKillmails(deps());
    list = { kind: 'refused' };
    await runCorpKillmails(deps());
    expect((await grant())!.status).toBe('active');
    await runCorpKillmails(deps());
    expect(await grant()).toMatchObject({ status: 'stopped', stoppedReason: 'esi-refused' });
  });

  it('can be turned on again after it stopped, and turned off while stopped', async () => {
    await save();
    dead = true;
    await runCorpKillmails(deps());
    dead = false;
    await save();
    expect(await grant()).toMatchObject({ status: 'active' });
    expect(await grant()).not.toHaveProperty('stoppedReason');
    dead = true;
    await runCorpKillmails(deps());
    await revokeCorpKillmailGrant(deps(), who(DIRECTOR), { corporationId: CORP });
    expect(await grant()).toBeUndefined();
  });

  it("stops members' reports while on, and takes them again after", async () => {
    await installRef(db, CORP).set({ guildId: '1', applicationId: '2' });
    killmail(400);
    const report = () =>
      reportLosses({ ...deps(), push: { send: async () => 'sent' } }, who(PILOT), call(PILOT), [
        { killmailId: 400, hash: hashOf(400) },
      ]);
    const takes = async () =>
      (await getSrpStatus(deps(), who(PILOT), call(PILOT))).takesLossReports;
    await save();
    expect(await takes()).toBe(false);
    expect(await report()).toEqual({ recorded: 0 });
    dead = true;
    await runCorpKillmails(deps());
    expect(await takes()).toBe(true);
    expect(await report()).toEqual({ recorded: 1 });
  });

  it('tells officers the state without the token, and who may change it', async () => {
    expect(await source()).toEqual({ status: 'off', canManage: false });
    await save();
    await runCorpKillmails(deps());
    expect(await source(DIRECTOR)).toEqual({
      status: 'on',
      canManage: true,
      characterId: DIRECTOR,
      characterName: 'Pilot 1',
      lastReadAt: T0,
    });
  });

  it('deletes the grant of a purged account and revokes it', async () => {
    await save();
    expect(await deleteCorpKillmailGrantsHeldBy(deps(), DIRECTOR)).toBe(1);
    expect(await grant()).toBeUndefined();
    expect(revoked).toEqual(['rt-1-1']);
  });
});
