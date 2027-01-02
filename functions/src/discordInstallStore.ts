import { randomBytes } from 'node:crypto';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { chunk } from './chunk.js';
import { isFiniteNumber, isPlainRecord } from './guards.js';
import { requireLiveRoles, verifyCallerToken, type Caller } from './actorAuth.js';
import { satisfies, type BookCall } from './corpTaxBook.js';
import { appUrlOf, findDiscordApp, type DiscordApp } from './discordApps.js';
import {
  DEFAULT_DISCORD_FEATURES,
  type DiscordFeed,
  type DiscordGuildLists,
  type DiscordInstall,
  type DiscordInstallPatch,
  type DiscordInstallView,
  type DiscordStarted,
} from './discordInstallModel.js';
import {
  DISCORD_CLAIMS,
  DISCORD_GUILDS,
  DISCORD_INSTALL_COLLECTION,
  DISCORD_INSTALL_DOC,
  DISCORD_LINKS,
  applyDiscordInstallPatch,
  patchedIds,
  type DiscordClaim,
} from './discordInstallTypes.js';
import { communityGuildRef } from './discordCommunityRecords.js';
import { discordFailure, statusOf, type DiscordBot } from './discordRest.js';
import type { SrpDeps } from './srpStore.js';
import { CORPS_COLLECTION } from './srpTypes.js';
import { MINUTE_MS } from './timeConstants.js';

export const DISCORD_CLAIM_TTL_MS = 15 * MINUTE_MS;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;

export const MANAGE_GUILD = 1n << 5n;
const ADMINISTRATOR = 1n << 3n;
const BOT_PERMISSIONS = (1 << 10) | (1 << 11) | (1 << 14) | (1 << 27) | (1 << 28);

export interface DiscordInstallDeps extends SrpDeps, DiscordBot {}

export const installRef = (db: Firestore, corporationId: number) =>
  db
    .collection(CORPS_COLLECTION)
    .doc(String(corporationId))
    .collection(DISCORD_INSTALL_COLLECTION)
    .doc(DISCORD_INSTALL_DOC);
export const guildRef = (db: Firestore, guildId: string) =>
  db.collection(DISCORD_GUILDS).doc(guildId);
export const linksOfGuild = (db: Firestore, guildId: string) =>
  db.collection(DISCORD_LINKS).where('guildId', '==', guildId);
const claimRef = (db: Firestore, code: string) => db.collection(DISCORD_CLAIMS).doc(code);

export async function installOfCorporation(
  db: Firestore,
  corporationId: number
): Promise<DiscordInstall | null> {
  return ((await installRef(db, corporationId).get()).data() as DiscordInstall | undefined) ?? null;
}

export async function installOfGuild(
  db: Firestore,
  guildId: string,
  applicationId?: string
): Promise<DiscordInstall | null> {
  const corporationId = await corporationOfGuild(db, guildId);
  if (corporationId === null) return null;
  const install = await installOfCorporation(db, corporationId);
  if (!install || install.guildId !== guildId) return null;
  return applicationId === undefined || install.applicationId === applicationId ? install : null;
}

export const botFor = (apps: readonly DiscordApp[], install: DiscordInstall): DiscordApp | null =>
  findDiscordApp(apps, install.applicationId);

export async function installedCorporationIds(db: Firestore): Promise<number[]> {
  const guilds = await db.collection(DISCORD_GUILDS).get();
  return [
    ...new Set(
      guilds.docs
        .map((doc) => doc.data().corporationId)
        .filter((id): id is number => isFiniteNumber(id))
    ),
  ];
}

export interface InstallTarget {
  install: DiscordInstall;
  app: DiscordApp;
  appUrl: string;
}

export interface FeedTarget extends InstallTarget {
  channelId: string;
}

type TargetDeps = Pick<DiscordBot, 'apps' | 'log'>;

function installTarget(apps: readonly DiscordApp[], install: DiscordInstall): InstallTarget | null {
  const app = botFor(apps, install);
  return app && { install, app, appUrl: appUrlOf(app) };
}

function feedTarget(
  apps: readonly DiscordApp[],
  install: DiscordInstall,
  feed: DiscordFeed
): FeedTarget | null {
  const channelId = install.channels?.[feed];
  if (!channelId) return null;
  const target = installTarget(apps, install);
  return target && { ...target, channelId };
}

export async function resolveFeedTarget(
  deps: TargetDeps & { db: Firestore },
  corporationId: number,
  feed: DiscordFeed
): Promise<FeedTarget | null> {
  try {
    const install = await installOfCorporation(deps.db, corporationId);
    if (!install?.channels?.[feed]) return null;
    const target = feedTarget(deps.apps, install, feed);
    if (!target) deps.log('Discord: no bot for the Install application', { corporationId });
    return target;
  } catch (err) {
    deps.log('Discord: Install could not be read', {
      corporationId,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return null;
  }
}

type LoopDeps = TargetDeps & { db: Firestore };

export async function forEachInstall(
  deps: LoopDeps,
  options: { failure: string },
  run: (target: InstallTarget) => Promise<void>
): Promise<number>;
export async function forEachInstall(
  deps: LoopDeps,
  options: { feed: DiscordFeed; failure: string },
  run: (target: FeedTarget) => Promise<void>
): Promise<number>;
export async function forEachInstall(
  deps: LoopDeps,
  options: { feed?: DiscordFeed; failure: string },
  run: (target: FeedTarget) => Promise<void>
): Promise<number> {
  let installs = 0;
  for (const corporationId of await installedCorporationIds(deps.db)) {
    try {
      const install = await installOfCorporation(deps.db, corporationId);
      if (!install) continue;
      const target = options.feed
        ? feedTarget(deps.apps, install, options.feed)
        : installTarget(deps.apps, install);
      if (!target) continue;
      installs++;
      await run(target as FeedTarget);
    } catch (err) {
      deps.log(options.failure, {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return installs;
}

export const newClaimCode = (): string =>
  [...randomBytes(CODE_LENGTH)].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

export function canManageGuild(permissions: string | undefined): boolean {
  try {
    return (BigInt(permissions ?? '0') & (MANAGE_GUILD | ADMINISTRATOR)) !== 0n;
  } catch {
    return false;
  }
}

export function appOrFail(deps: Pick<DiscordBot, 'apps'>, applicationId: string): DiscordApp {
  const app = findDiscordApp(deps.apps, applicationId);
  if (!app) throw new HttpsError('invalid-argument', 'Unknown Discord application');
  return app;
}

export function installUrl(applicationId: string): string {
  return (
    `https://discord.com/oauth2/authorize?client_id=${applicationId}` +
    `&scope=bot+applications.commands&permissions=${BOT_PERMISSIONS}`
  );
}

export async function authorizeDirector(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall
): Promise<{ characterId: number; name: string }> {
  const actor = await verifyCallerToken(deps, caller, call.accessToken);
  await requireLiveRoles(deps, actor, {
    corporationId: call.corporationId,
    need: (roles) => satisfies(roles, 'director'),
    denied: { message: 'This needs the Director role', reason: 'role-required' },
  });
  return { characterId: actor.characterId, name: actor.claims.name };
}

export async function startDiscordInstall(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall,
  applicationId: string
): Promise<DiscordStarted> {
  appOrFail(deps, applicationId);
  const director = await authorizeDirector(deps, caller, call);
  if ((await installRef(deps.db, call.corporationId).get()).exists) {
    throw new HttpsError('failed-precondition', 'A Discord server is already connected', {
      reason: 'already-installed',
    });
  }
  const now = deps.now();
  const code = newClaimCode();
  const claim: DiscordClaim = {
    corporationId: call.corporationId,
    applicationId,
    startedBy: director,
    createdAt: now,
    expiresAt: now + DISCORD_CLAIM_TTL_MS,
  };
  const earlier = await deps.db
    .collection(DISCORD_CLAIMS)
    .where('corporationId', '==', call.corporationId)
    .get();
  const batch = deps.db.batch();
  earlier.docs.forEach((doc) => batch.delete(doc.ref));
  batch.create(claimRef(deps.db, code), claim);
  await batch.commit();
  return { code, expiresAt: claim.expiresAt, installUrl: installUrl(applicationId) };
}

export type ConnectResult =
  | { status: 'connected'; corporationId: number; guildId: string }
  | { status: 'bad-code' | 'expired' | 'wrong-app' | 'guild-taken' | 'corporation-taken' };

export async function connectDiscordGuild(
  deps: Pick<DiscordInstallDeps, 'db' | 'now'>,
  input: { code: string; guildId: string; applicationId: string; discordUserId: string }
): Promise<ConnectResult> {
  const code = input.code.trim().toUpperCase();
  return deps.db.runTransaction(async (tx): Promise<ConnectResult> => {
    const claimSnap = await tx.get(claimRef(deps.db, code));
    if (!claimSnap.exists) return { status: 'bad-code' };
    const claim = claimSnap.data() as DiscordClaim;
    const now = deps.now();
    if (claim.expiresAt <= now) return { status: 'expired' };
    if (claim.applicationId !== input.applicationId) return { status: 'wrong-app' };
    const [guildSnap, installSnap] = await Promise.all([
      tx.get(guildRef(deps.db, input.guildId)),
      tx.get(installRef(deps.db, claim.corporationId)),
    ]);
    if (guildSnap.exists) return { status: 'guild-taken' };
    if (installSnap.exists) return { status: 'corporation-taken' };
    const install: DiscordInstall = {
      guildId: input.guildId,
      applicationId: input.applicationId,
      corporationId: claim.corporationId,
      channels: {},
      roles: {},
      features: DEFAULT_DISCORD_FEATURES,
      startedBy: claim.startedBy,
      connectedByDiscordUserId: input.discordUserId,
      connectedAt: now,
      updatedAt: now,
    };
    tx.create(installRef(deps.db, claim.corporationId), install);
    tx.create(guildRef(deps.db, input.guildId), {
      corporationId: claim.corporationId,
      applicationId: input.applicationId,
    });
    tx.delete(claimSnap.ref);
    return { status: 'connected', corporationId: claim.corporationId, guildId: input.guildId };
  });
}

export async function recordGuildName(
  deps: Pick<DiscordInstallDeps, 'db'>,
  corporationId: number,
  guildName: string
): Promise<void> {
  await installRef(deps.db, corporationId).update({ guildName });
}

export async function withGuildName<
  I extends { guildId: string; applicationId: string; guildName?: string },
>(
  deps: Pick<DiscordBot, 'apps' | 'rest' | 'log'>,
  install: I,
  record: (guildName: string) => Promise<unknown>
): Promise<I> {
  const app = findDiscordApp(deps.apps, install.applicationId);
  if (install.guildName !== undefined || !app) return install;
  try {
    const guild = await deps.rest(app, 'GET', `/guilds/${install.guildId}`);
    const name = isPlainRecord(guild) ? guild.name : undefined;
    if (typeof name !== 'string') return install;
    await record(name);
    return { ...install, guildName: name };
  } catch (err) {
    deps.log('Discord server name could not be read', {
      guildId: install.guildId,
      status: statusOf(err),
    });
    return install;
  }
}

export async function getDiscordInstall(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall
): Promise<DiscordInstallView> {
  await authorizeDirector(deps, caller, call);
  const install = await installOfCorporation(deps.db, call.corporationId);
  if (install) {
    const named = await withGuildName(deps, install, (name) =>
      recordGuildName(deps, install.corporationId, name)
    );
    return { install: named, pending: null };
  }
  const claims = await deps.db
    .collection(DISCORD_CLAIMS)
    .where('corporationId', '==', call.corporationId)
    .get();
  const now = deps.now();
  const live = claims.docs.find((doc) => (doc.data() as DiscordClaim).expiresAt > now);
  return {
    install: null,
    pending: live ? { code: live.id, expiresAt: (live.data() as DiscordClaim).expiresAt } : null,
  };
}

const TEXT_CHANNEL_TYPES = new Set([0, 5]);

const DELETE_BATCH = 400;

async function dropInstall(db: Firestore, install: DiscordInstall): Promise<void> {
  const links = await linksOfGuild(db, install.guildId).select().get();
  await Promise.all(
    chunk(links.docs, DELETE_BATCH).map((part) => {
      const linkBatch = db.batch();
      part.forEach((doc) => linkBatch.delete(doc.ref));
      return linkBatch.commit();
    })
  );
  const batch = db.batch();
  batch.delete(installRef(db, install.corporationId));
  batch.delete(guildRef(db, install.guildId));
  await batch.commit();
}

export async function corporationOfGuild(db: Firestore, guildId: string): Promise<number | null> {
  const guild = await guildRef(db, guildId).get();
  const corporationId = (guild.data() as { corporationId?: unknown } | undefined)?.corporationId;
  return typeof corporationId === 'number' ? corporationId : null;
}

export async function disconnectDiscordGuild(
  db: Firestore,
  guildId: string,
  corporationId: number
): Promise<boolean> {
  if ((await corporationOfGuild(db, guildId)) !== corporationId) return false;
  const install = await installOfCorporation(db, corporationId);
  if (install?.guildId === guildId) await dropInstall(db, install);
  else await guildRef(db, guildId).delete();
  return true;
}

export async function botInGuild(
  deps: Pick<DiscordInstallDeps, 'rest' | 'log'>,
  app: DiscordApp,
  guildId: string
): Promise<boolean | null> {
  try {
    const after = (BigInt(guildId) - 1n).toString();
    const first = await deps.rest(app, 'GET', `/users/@me/guilds?after=${after}&limit=1`);
    if (!Array.isArray(first)) return null;
    return first.some((guild) => isPlainRecord(guild) && guild.id === guildId);
  } catch (err) {
    deps.log('Discord server membership could not be confirmed', {
      guildId,
      status: statusOf(err),
    });
    return null;
  }
}

export async function readGuildLists(
  deps: Pick<DiscordBot, 'apps' | 'rest' | 'log'>,
  install: { guildId: string; applicationId: string },
  drop: () => Promise<void>
): Promise<DiscordGuildLists> {
  const app = appOrFail(deps, install.applicationId);
  try {
    const [rawChannels, rawRoles] = await Promise.all([
      deps.rest(app, 'GET', `/guilds/${install.guildId}/channels`),
      deps.rest(app, 'GET', `/guilds/${install.guildId}/roles`),
    ]);
    const channels = (Array.isArray(rawChannels) ? rawChannels : [])
      .filter((c) => TEXT_CHANNEL_TYPES.has(c?.type))
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((c) => ({ id: String(c.id), name: String(c.name) }));
    const roles = (Array.isArray(rawRoles) ? rawRoles : [])
      .filter((r) => r?.id !== install.guildId && r?.managed !== true)
      .sort((a, b) => (b.position ?? 0) - (a.position ?? 0))
      .map((r) => ({ id: String(r.id), name: String(r.name) }));
    return { channels, roles };
  } catch (err) {
    const failure = discordFailure(err);
    if (failure !== 'gone' && failure !== 'denied') throw err;
    const present = await botInGuild(deps, app, install.guildId);
    if (present === false) {
      await drop();
      throw new HttpsError('failed-precondition', 'The bot is no longer in this server', {
        reason: 'bot-removed',
      });
    }
    if (present === true && failure === 'denied') {
      throw new HttpsError('failed-precondition', 'The bot lacks a permission in this server', {
        reason: 'bot-lacks-permission',
      });
    }
    throw err;
  }
}

const readGuild = (deps: DiscordInstallDeps, install: DiscordInstall) =>
  readGuildLists(deps, install, () => dropInstall(deps.db, install));

export async function leaveGuildIfUnused(
  deps: Pick<DiscordInstallDeps, 'db' | 'rest' | 'log'>,
  app: DiscordApp,
  guildId: string
): Promise<void> {
  const uses = await Promise.all([
    guildRef(deps.db, guildId).get(),
    communityGuildRef(deps.db, guildId).get(),
  ]);
  if (uses.some((use) => use.get('applicationId') === app.id)) return;
  await deps.rest(app, 'DELETE', `/users/@me/guilds/${guildId}`).catch((err: unknown) => {
    deps.log('Discord bot could not leave a server', { guildId, status: statusOf(err) });
  });
}

const noInstall = () =>
  new HttpsError('failed-precondition', 'No Discord server is connected', {
    reason: 'no-install',
  });

async function installOrFail(deps: DiscordInstallDeps, call: BookCall): Promise<DiscordInstall> {
  const install = await installOfCorporation(deps.db, call.corporationId);
  if (!install) throw noInstall();
  return install;
}

export async function listDiscordGuild(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall
): Promise<DiscordGuildLists> {
  await authorizeDirector(deps, caller, call);
  return readGuild(deps, await installOrFail(deps, call));
}

export async function saveDiscordInstall(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall,
  patch: DiscordInstallPatch
): Promise<DiscordInstall> {
  await authorizeDirector(deps, caller, call);
  const install = await installOrFail(deps, call);
  const ids = patchedIds(patch);
  if (ids.channels.length > 0 || ids.roles.length > 0) {
    const guild = await readGuild(deps, install);
    const channelIds = new Set(guild.channels.map((c) => c.id));
    const roleIds = new Set(guild.roles.map((r) => r.id));
    if (
      !ids.channels.every((id) => channelIds.has(id)) ||
      !ids.roles.every((id) => roleIds.has(id))
    ) {
      throw new HttpsError('invalid-argument', 'That channel or role is not in the server', {
        reason: 'not-in-server',
      });
    }
  }
  const ref = installRef(deps.db, call.corporationId);
  return deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw noInstall();
    const next = applyDiscordInstallPatch(snap.data() as DiscordInstall, patch, deps.now());
    tx.set(ref, next);
    return next;
  });
}

export async function removeDiscordInstall(
  deps: DiscordInstallDeps,
  caller: Caller,
  call: BookCall
): Promise<void> {
  await authorizeDirector(deps, caller, call);
  const install = await installOfCorporation(deps.db, call.corporationId);
  if (!install) return;
  await dropInstall(deps.db, install);
  const app = botFor(deps.apps, install);
  if (app) await leaveGuildIfUnused(deps, app, install.guildId);
}
