import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import type { Caller } from './actorAuth.js';
import { isCurrentMember, communityRef, memberRef, requireAdmin } from './communitiesStore.js';
import { findDiscordApp } from './discordApps.js';
import {
  DEFAULT_DISCORD_COMMUNITY_OPTIONS,
  DISCORD_COMMUNITY_FEEDS,
  DISCORD_COMMUNITY_OPTIONS,
  type DiscordCommunityInstallView,
  type DiscordCommunityOptions,
  type DiscordCommunityPatch,
  type DiscordCommunityView,
  type DiscordGuildLists,
  type DiscordStarted,
} from './discordCommunityModel.js';
import {
  claimsOfCommunity,
  communityClaimRef,
  communityGuildRef,
  communityInstallOf,
  communityInstallRef,
  communityOfGuild,
  deleteCommunityDiscord,
  type CommunityConnector,
  type DiscordCommunityClaim,
  type DiscordCommunityInstall,
} from './discordCommunityRecords.js';
import {
  DISCORD_CLAIM_TTL_MS,
  appOrFail,
  installUrl,
  leaveGuildIfUnused,
  newClaimCode,
  readGuildLists,
} from './discordInstallStore.js';
import { isSnowflake } from './discordInstallModel.js';
import { statusOf, type DiscordBot } from './discordRest.js';
import { isPlainRecord } from './guards.js';

export interface DiscordCommunityDeps extends DiscordBot {
  db: Firestore;
  now: () => number;
}

function settingsOf<K extends string, V>(
  value: unknown,
  field: string,
  keys: readonly K[],
  valid: (entry: unknown) => entry is V
): Partial<Record<K, V>> {
  if (!isPlainRecord(value)) {
    throw new HttpsError('invalid-argument', `${field} must be an object`);
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!(keys as readonly string[]).includes(key) || !valid(entry)) {
      throw new HttpsError('invalid-argument', `${field}.${key} is not a valid setting`);
    }
  }
  return value as Partial<Record<K, V>>;
}

const isChannel = (value: unknown): value is string | null => value === null || isSnowflake(value);
const isFlag = (value: unknown): value is boolean => typeof value === 'boolean';

export function parseDiscordCommunityPatch(data: unknown): DiscordCommunityPatch {
  if (!isPlainRecord(data)) throw new HttpsError('invalid-argument', 'patch must be an object');
  const patch: DiscordCommunityPatch = {};
  if (data.channels !== undefined) {
    patch.channels = settingsOf(data.channels, 'channels', DISCORD_COMMUNITY_FEEDS, isChannel);
  }
  if (data.options !== undefined) {
    patch.options = settingsOf(data.options, 'options', DISCORD_COMMUNITY_OPTIONS, isFlag);
  }
  return patch;
}

export async function connectorStillAdmin(
  db: Firestore,
  communityId: string,
  connector: CommunityConnector
): Promise<boolean> {
  const community = await communityRef(db, communityId).get();
  if (community.get('adminUid') !== connector.uid) return false;
  return isCurrentMember(db, communityId, connector);
}

const noInstall = () =>
  new HttpsError('failed-precondition', 'No Discord server is connected', {
    reason: 'no-install',
  });

async function installOrFail(db: Firestore, communityId: string) {
  const install = await communityInstallOf(db, communityId);
  if (!install) throw noInstall();
  return install;
}

async function viewOfInstall(
  db: Firestore,
  install: DiscordCommunityInstall
): Promise<DiscordCommunityInstallView> {
  return {
    guildId: install.guildId,
    applicationId: install.applicationId,
    ...(install.guildName === undefined ? {} : { guildName: install.guildName }),
    channels: install.channels,
    options: install.options,
    connectedByName: install.connectedBy.name,
    connectedAt: install.connectedAt,
    updatedAt: install.updatedAt,
    paused: !(await connectorStillAdmin(db, install.communityId, install.connectedBy)),
  };
}

async function withGuildName(
  deps: DiscordCommunityDeps,
  install: DiscordCommunityInstall
): Promise<DiscordCommunityInstall> {
  const app = findDiscordApp(deps.apps, install.applicationId);
  if (install.guildName !== undefined || !app) return install;
  try {
    const guild = await deps.rest(app, 'GET', `/guilds/${install.guildId}`);
    const name = isPlainRecord(guild) ? guild.name : undefined;
    if (typeof name !== 'string') return install;
    await communityInstallRef(deps.db, install.communityId).update({ guildName: name });
    return { ...install, guildName: name };
  } catch (err) {
    deps.log('Discord server name could not be read', {
      guildId: install.guildId,
      status: statusOf(err),
    });
    return install;
  }
}

export async function startCommunityDiscord(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string,
  applicationId: string
): Promise<DiscordStarted> {
  appOrFail(deps, applicationId);
  await requireAdmin(deps.db, communityId, caller);
  if (await communityInstallOf(deps.db, communityId)) {
    throw new HttpsError('failed-precondition', 'A Discord server is already connected', {
      reason: 'already-installed',
    });
  }
  const now = deps.now();
  const code = newClaimCode();
  const member = await memberRef(deps.db, communityId, caller.uid).get();
  const claim: DiscordCommunityClaim = {
    communityId,
    applicationId,
    startedBy: {
      uid: caller.uid,
      ownerHash: caller.ownerHash,
      name: String(member.get('characterName') ?? ''),
    },
    createdAt: now,
    expiresAt: now + DISCORD_CLAIM_TTL_MS,
  };
  const batch = deps.db.batch();
  (await claimsOfCommunity(deps.db, communityId)).forEach((doc) => batch.delete(doc.ref));
  batch.create(communityClaimRef(deps.db, code), claim);
  await batch.commit();
  return { code, expiresAt: claim.expiresAt, installUrl: installUrl(applicationId) };
}

export async function getCommunityDiscord(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string
): Promise<DiscordCommunityView> {
  await requireAdmin(deps.db, communityId, caller);
  const install = await communityInstallOf(deps.db, communityId);
  if (install) {
    return {
      install: await viewOfInstall(deps.db, await withGuildName(deps, install)),
      pending: null,
    };
  }
  const now = deps.now();
  const live = (await claimsOfCommunity(deps.db, communityId)).find(
    (doc) => (doc.data() as DiscordCommunityClaim).expiresAt > now
  );
  return {
    install: null,
    pending: live
      ? { code: live.id, expiresAt: (live.data() as DiscordCommunityClaim).expiresAt }
      : null,
  };
}

const guildOf = (deps: DiscordCommunityDeps, install: DiscordCommunityInstall) =>
  readGuildLists(deps, install, () => deleteCommunityDiscord(deps.db, install.communityId));

export async function listCommunityDiscordGuild(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string
): Promise<DiscordGuildLists> {
  await requireAdmin(deps.db, communityId, caller);
  return guildOf(deps, await installOrFail(deps.db, communityId));
}

export async function saveCommunityDiscord(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string,
  patch: DiscordCommunityPatch
): Promise<DiscordCommunityInstallView> {
  await requireAdmin(deps.db, communityId, caller);
  const install = await installOrFail(deps.db, communityId);
  const picked = Object.values(patch.channels ?? {}).filter((id): id is string => id !== null);
  if (picked.length > 0) {
    const known = new Set((await guildOf(deps, install)).channels.map((channel) => channel.id));
    if (!picked.every((id) => known.has(id))) {
      throw new HttpsError('invalid-argument', 'That channel is not in the server', {
        reason: 'not-in-server',
      });
    }
  }
  const ref = communityInstallRef(deps.db, communityId);
  const next = await deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data() as DiscordCommunityInstall | undefined;
    if (!held) throw noInstall();
    const channels = { ...held.channels };
    for (const feed of DISCORD_COMMUNITY_FEEDS) {
      const value = patch.channels?.[feed];
      if (value === null) delete channels[feed];
      else if (value !== undefined) channels[feed] = value;
    }
    const options: DiscordCommunityOptions = { ...held.options, ...patch.options };
    const saved = { ...held, channels, options, updatedAt: deps.now() };
    tx.set(ref, saved);
    return saved;
  });
  return viewOfInstall(deps.db, next);
}

export async function removeCommunityDiscord(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string
): Promise<void> {
  await requireAdmin(deps.db, communityId, caller);
  const install = await communityInstallOf(deps.db, communityId);
  await deleteCommunityDiscord(deps.db, communityId);
  if (!install) return;
  const app = findDiscordApp(deps.apps, install.applicationId);
  if (app) await leaveGuildIfUnused(deps, app, install.guildId);
}

export type CommunityConnectStatus =
  | 'connected'
  | 'bad-code'
  | 'expired'
  | 'wrong-app'
  | 'guild-taken'
  | 'community-taken'
  | 'not-admin';

export async function connectCommunityGuild(
  deps: Pick<DiscordCommunityDeps, 'db' | 'now'>,
  input: { code: string; guildId: string; applicationId: string; discordUserId: string }
): Promise<CommunityConnectStatus> {
  const code = input.code.trim().toUpperCase();
  const claimRef = communityClaimRef(deps.db, code);
  const found = (await claimRef.get()).data() as DiscordCommunityClaim | undefined;
  if (!found) return 'bad-code';
  if (!(await connectorStillAdmin(deps.db, found.communityId, found.startedBy))) {
    return 'not-admin';
  }
  return deps.db.runTransaction(async (tx): Promise<CommunityConnectStatus> => {
    const claimSnap = await tx.get(claimRef);
    if (!claimSnap.exists) return 'bad-code';
    const claim = claimSnap.data() as DiscordCommunityClaim;
    const now = deps.now();
    if (claim.expiresAt <= now) return 'expired';
    if (claim.applicationId !== input.applicationId) return 'wrong-app';
    const guild = communityGuildRef(deps.db, input.guildId);
    const installAt = communityInstallRef(deps.db, claim.communityId);
    const [guildSnap, installSnap] = await Promise.all([tx.get(guild), tx.get(installAt)]);
    if (guildSnap.exists) return 'guild-taken';
    if (installSnap.exists) return 'community-taken';
    const install: DiscordCommunityInstall = {
      communityId: claim.communityId,
      guildId: input.guildId,
      applicationId: input.applicationId,
      channels: {},
      options: DEFAULT_DISCORD_COMMUNITY_OPTIONS,
      connectedBy: claim.startedBy,
      connectedByDiscordUserId: input.discordUserId,
      connectedAt: now,
      updatedAt: now,
    };
    tx.create(installAt, install);
    tx.create(guild, { communityId: claim.communityId, applicationId: input.applicationId });
    tx.delete(claimRef);
    return 'connected';
  });
}

export async function disconnectCommunityGuild(
  db: Firestore,
  guildId: string,
  communityId: string
): Promise<boolean> {
  if ((await communityOfGuild(db, guildId)) !== communityId) return false;
  await deleteCommunityDiscord(db, communityId);
  return true;
}
