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
} from './discordCommunityModel.js';
import type { DiscordGuildLists, DiscordStarted } from './discordInstallModel.js';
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
  withGuildName,
} from './discordInstallStore.js';
import { mergeMap, settingGroups, strictFlags, strictMap } from './discordInstallTypes.js';
import type { DiscordBot } from './discordRest.js';

export interface DiscordCommunityDeps extends DiscordBot {
  db: Firestore;
  now: () => number;
}

export function parseDiscordCommunityPatch(input: unknown): DiscordCommunityPatch {
  const data = settingGroups(input, ['channels', 'options']);
  const patch: DiscordCommunityPatch = {};
  if (data.channels !== undefined) {
    patch.channels = strictMap(data.channels, 'channels', DISCORD_COMMUNITY_FEEDS);
  }
  if (data.options !== undefined) {
    patch.options = strictFlags(data.options, 'options', DISCORD_COMMUNITY_OPTIONS);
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
      install: await viewOfInstall(
        deps.db,
        await withGuildName(deps, install, (guildName) =>
          communityInstallRef(deps.db, communityId).update({ guildName })
        )
      ),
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

const guildListsOf = (deps: DiscordCommunityDeps, install: DiscordCommunityInstall) =>
  readGuildLists(deps, install, () => deleteCommunityDiscord(deps.db, install.communityId));

export async function listCommunityDiscordGuild(
  deps: DiscordCommunityDeps,
  caller: Caller,
  communityId: string
): Promise<DiscordGuildLists> {
  await requireAdmin(deps.db, communityId, caller);
  return guildListsOf(deps, await installOrFail(deps.db, communityId));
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
    const known = new Set(
      (await guildListsOf(deps, install)).channels.map((channel) => channel.id)
    );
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
    const channels = mergeMap(held.channels, patch.channels);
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
  await leavingCommunityDiscord(deps, communityId, () =>
    deleteCommunityDiscord(deps.db, communityId)
  );
}

export async function leavingCommunityDiscord(
  deps: DiscordCommunityDeps,
  communityId: string,
  remove: () => Promise<void>
): Promise<void> {
  const install = await communityInstallOf(deps.db, communityId);
  await remove();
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
