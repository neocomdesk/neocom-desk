import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { verifyCallerToken, type Caller } from './actorAuth.js';
import { BILLED_BY_COLLECTION, type BookCall } from './corpTaxBook.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import {
  authorizeDirector,
  canManageGuild,
  installForGuild,
  installRef,
  linksOfGuild,
  type DiscordInstallDeps,
} from './discordInstallStore.js';
import {
  DISCORD_LINKS,
  isSnowflake,
  type DiscordInstall,
  type DiscordRoleKey,
} from './discordInstallTypes.js';
import {
  EPHEMERAL,
  ResponseType,
  type InteractionHandler,
  type InteractionResponse,
} from './discordInteractions.js';
import { decideDiscordRole, discordNick, roleChanges } from './discordLinkRoles.js';
import {
  DISCORD_LINK_TTL_MS,
  readDiscordLinkToken,
  signDiscordLinkToken,
  type DiscordLinkPayload,
} from './discordLinkToken.js';
import { DiscordApiError } from './discordRest.js';
import { isPlainRecord } from './guards.js';
import { PLAYERS_COLLECTION, PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import type { PlayerCharacterDoc, PlayerDoc } from './playerLayer.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { uidForCharacter } from './verifyEveToken.js';
import { ensureLabelledVettingInvite } from './vettingStore.js';

export const LINK_BUTTON_ID = 'discordLink';
export const DEFAULT_APP_URL = 'https://neocomdesk.com';
export const VETTING_INVITE_LABEL = 'Discord';
const GUILD_NAME_MAX = 100;

export interface DiscordLink {
  guildId: string;
  discordUserId: string;
  characterId: number;
  role: DiscordRoleKey;
  linkedAt: number;
}

export interface DiscordLinkDeps extends DiscordInstallDeps {
  linkKey: () => Buffer;
  affiliations: AffiliationLookup;
}

const linkRef = (db: Firestore, guildId: string, discordUserId: string) =>
  db.collection(DISCORD_LINKS).doc(`${guildId}:${discordUserId}`);

const ephemeral = (content: string, extra: Record<string, unknown> = {}): InteractionResponse => ({
  type: ResponseType.Message,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] }, ...extra },
});

const NOT_CONNECTED = 'This server is not connected to Neocom Desk yet.';

const linkUrl = (app: DiscordApp, token: string): string =>
  `${app.appUrl ?? DEFAULT_APP_URL}/discord/link/${token}`;

export function linkButtonHandler(deps: {
  db: Firestore;
  now: () => number;
  linkKey: () => Buffer;
}): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const user = interaction.member?.user;
    if (!guildId || !user?.id) return ephemeral('Use this button in the server.');
    const install = await installForGuild(deps.db, guildId);
    if (!install || install.applicationId !== app.id) return ephemeral(NOT_CONNECTED);
    const payload: DiscordLinkPayload = {
      applicationId: app.id,
      guildId,
      discordUserId: user.id,
      discordName: discordNick(user.global_name || user.username || 'you'),
      guildName: [...(install.guildName ?? '')].slice(0, GUILD_NAME_MAX).join(''),
      expiresAt: deps.now() + DISCORD_LINK_TTL_MS,
    };
    const url = linkUrl(app, signDiscordLinkToken(deps.linkKey(), payload));
    return ephemeral(
      'Open this link and sign in with EVE to pick your Character. It works for 15 minutes.',
      {
        components: [
          { type: 1, components: [{ type: 2, style: 5, label: 'Link your character', url }] },
        ],
      }
    );
  };
}

type Rest = DiscordInstallDeps['rest'];

export function postLinkButtonHandler(deps: { db: Firestore; rest: Rest }): InteractionHandler {
  return async (interaction, app) => {
    const guildId = interaction.guild_id;
    const channelId = interaction.channel_id;
    if (!guildId || !channelId) return ephemeral('Run this in a server channel.');
    if (!canManageGuild(interaction.member?.permissions)) {
      return ephemeral('You need the Manage Server permission to post the Link button.');
    }
    const install = await installForGuild(deps.db, guildId);
    if (!install || install.applicationId !== app.id) return ephemeral(NOT_CONNECTED);
    try {
      await deps.rest(app, 'POST', `/channels/${channelId}/messages`, {
        content:
          'Link your EVE Character to get your corporation role and your Character name here.',
        allowed_mentions: { parse: [] },
        components: [
          {
            type: 1,
            components: [
              { type: 2, style: 1, label: 'Link your character', custom_id: LINK_BUTTON_ID },
            ],
          },
        ],
      });
    } catch (err) {
      if (err instanceof DiscordApiError && (err.status === 403 || err.status === 404)) {
        return ephemeral('I cannot post in this channel. Let me send messages here and try again.');
      }
      throw err;
    }
    return ephemeral('Posted. Pin it so new members find it.');
  };
}

export interface DiscordLinkInput {
  accessToken: string | undefined;
  token: unknown;
  guildId: unknown;
}

export function parseDiscordLinkInput(data: unknown): DiscordLinkInput {
  const d = isPlainRecord(data) ? data : {};
  return {
    accessToken: typeof d.accessToken === 'string' ? d.accessToken : undefined,
    token: d.token,
    guildId: d.guildId,
  };
}

function readToken(deps: DiscordLinkDeps, token: unknown): DiscordLinkPayload {
  if (typeof token !== 'string' || token.length > 2048) {
    throw new HttpsError('invalid-argument', 'That link is not right', { reason: 'bad-link' });
  }
  const read = readDiscordLinkToken(deps.linkKey(), token, deps.now());
  if (read.ok) return read.payload;
  if (read.reason === 'expired') {
    throw new HttpsError('failed-precondition', 'That link has expired', {
      reason: 'link-expired',
    });
  }
  throw new HttpsError('invalid-argument', 'That link is not right', { reason: 'bad-link' });
}

async function installFor(deps: DiscordLinkDeps, payload: DiscordLinkPayload) {
  const install = await installForGuild(deps.db, payload.guildId);
  const app = install ? findDiscordApp(deps.apps, install.applicationId) : null;
  if (!install || !app || install.applicationId !== payload.applicationId) {
    throw new HttpsError('failed-precondition', 'That server is no longer connected', {
      reason: 'no-install',
    });
  }
  return { install, app };
}

export interface DiscordLinkPreview {
  discordName: string;
  guildName: string;
  expiresAt: number;
}

export async function previewDiscordLink(
  deps: DiscordLinkDeps,
  token: unknown
): Promise<DiscordLinkPreview> {
  const payload = readToken(deps, token);
  const { install } = await installFor(deps, payload);
  return {
    discordName: payload.discordName,
    guildName: install.guildName ?? payload.guildName,
    expiresAt: payload.expiresAt,
  };
}

export async function provenGroup(
  db: Firestore,
  characterId: number,
  ownerHash: string
): Promise<number[]> {
  const link = (
    await db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(characterId)).get()
  ).data() as PlayerCharacterDoc | undefined;
  if (!link || link.ownerHash !== ownerHash) return [characterId];
  const player = (await db.collection(PLAYERS_COLLECTION).doc(link.playerId).get()).data() as
    PlayerDoc | undefined;
  return [...new Set([characterId, ...(player?.characterIds ?? [])])];
}

async function minedAt(
  db: Firestore,
  corporationId: number,
  characterIds: readonly number[]
): Promise<boolean> {
  const snaps = await db.getAll(
    ...characterIds.map((id) => db.collection(BILLED_BY_COLLECTION).doc(uidForCharacter(id)))
  );
  return snaps.some((snap) => {
    const books = snap.data()?.books;
    return isPlainRecord(books) && books[String(corporationId)] !== undefined;
  });
}

export async function linkedRole(
  deps: Pick<DiscordLinkDeps, 'db' | 'affiliations'>,
  corporationId: number,
  characterIds: readonly number[]
): Promise<DiscordRoleKey> {
  const found = await deps.affiliations([...characterIds]);
  const inCorporation = [...found.values()].some((a) => a.corporationId === corporationId);
  const minedHere = !inCorporation && (await minedAt(deps.db, corporationId, characterIds));
  return decideDiscordRole({ inCorporation, minedHere });
}

async function noteOfficers(
  deps: DiscordLinkDeps,
  app: DiscordApp,
  install: DiscordInstall,
  content: string
): Promise<void> {
  const channel = install.channels.officer;
  if (!channel) {
    deps.log('Discord officer note had no channel', { guildId: install.guildId });
    return;
  }
  await deps
    .rest(app, 'POST', `/channels/${channel}/messages`, {
      content,
      allowed_mentions: { parse: [] },
    })
    .catch((err: unknown) =>
      deps.log('Discord officer note failed', {
        guildId: install.guildId,
        status: err instanceof DiscordApiError ? err.status : undefined,
      })
    );
}

async function attempt(step: () => Promise<unknown>): Promise<boolean> {
  try {
    await step();
    return true;
  } catch (err) {
    if (err instanceof DiscordApiError && err.status < 500) return false;
    throw err;
  }
}

async function setRoles(
  deps: DiscordLinkDeps,
  app: DiscordApp,
  install: DiscordInstall,
  discordUserId: string,
  role: DiscordRoleKey | null
): Promise<boolean> {
  const member = `/guilds/${install.guildId}/members/${discordUserId}`;
  const { add, remove } = roleChanges(install.roles, role);
  let ok = true;
  for (const id of add)
    ok = (await attempt(() => deps.rest(app, 'PUT', `${member}/roles/${id}`))) && ok;
  for (const id of remove) {
    ok = (await attempt(() => deps.rest(app, 'DELETE', `${member}/roles/${id}`))) && ok;
  }
  return ok;
}

export interface DiscordLinkResult {
  guildName: string;
  role: DiscordRoleKey;
  renamed: boolean;
  roleSet: boolean;
  apply: { corporationId: number; invite: string | null } | null;
}

export async function linkDiscordAccount(
  deps: DiscordLinkDeps,
  caller: Caller,
  input: { accessToken: string | undefined; token: unknown }
): Promise<DiscordLinkResult> {
  const actor = await verifyCallerToken(deps, caller, input.accessToken);
  const payload = readToken(deps, input.token);
  const { install, app } = await installFor(deps, payload);
  const characterIds = await provenGroup(deps.db, actor.characterId, actor.claims.ownerHash);
  const role = await linkedRole(deps, install.corporationId, characterIds);
  const link: DiscordLink = {
    guildId: install.guildId,
    discordUserId: payload.discordUserId,
    characterId: actor.characterId,
    role,
    linkedAt: deps.now(),
  };
  await linkRef(deps.db, link.guildId, link.discordUserId).set(link);
  const name = actor.claims.name;
  const renamed = await attempt(() =>
    deps.rest(app, 'PATCH', `/guilds/${install.guildId}/members/${payload.discordUserId}`, {
      nick: discordNick(name),
    })
  );
  const roleSet = await setRoles(deps, app, install, payload.discordUserId, role);
  if (!renamed || !roleSet) {
    const missed = [!renamed && 'rename', !roleSet && 'set the role of']
      .filter(Boolean)
      .join(' or ');
    await noteOfficers(
      deps,
      app,
      install,
      `I could not ${missed} <@${payload.discordUserId}>, linked to ${name}. ` +
        'Move my role above theirs in Server Settings, then ask them to link again.'
    );
  }
  let apply: DiscordLinkResult['apply'] = null;
  if (role !== 'corpMember' && install.features.vettingInvite) {
    const invite = await ensureLabelledVettingInvite(deps.db, install.corporationId, {
      label: VETTING_INVITE_LABEL,
      createdBy: install.startedBy,
      now: deps.now(),
    });
    if (invite.status === 'open') {
      apply = { corporationId: install.corporationId, invite: invite.code };
    }
  }
  return {
    guildName: install.guildName ?? payload.guildName,
    role,
    renamed,
    roleSet,
    apply,
  };
}

export interface MyDiscordLink {
  guildId: string;
  guildName: string;
  role: DiscordRoleKey;
  linkedAt: number;
}

async function myLinks(deps: DiscordLinkDeps, characterId: number) {
  const found = await deps.db
    .collection(DISCORD_LINKS)
    .where('characterId', '==', characterId)
    .get();
  return found.docs.map((doc) => ({ ref: doc.ref, link: doc.data() as DiscordLink }));
}

export async function listMyDiscordLinks(
  deps: DiscordLinkDeps,
  caller: Caller,
  input: { accessToken: string | undefined }
): Promise<MyDiscordLink[]> {
  const actor = await verifyCallerToken(deps, caller, input.accessToken);
  const links = await myLinks(deps, actor.characterId);
  const installs = new Map<string, DiscordInstall | null>();
  for (const { link } of links) {
    if (!installs.has(link.guildId)) {
      installs.set(link.guildId, await installForGuild(deps.db, link.guildId));
    }
  }
  return links
    .map(({ link }) => ({
      guildId: link.guildId,
      guildName: installs.get(link.guildId)?.guildName ?? '',
      role: link.role,
      linkedAt: link.linkedAt,
    }))
    .sort((a, b) => a.linkedAt - b.linkedAt);
}

export async function unlinkDiscordAccount(
  deps: DiscordLinkDeps,
  caller: Caller,
  input: { accessToken: string | undefined; guildId: unknown }
): Promise<void> {
  if (!isSnowflake(input.guildId)) {
    throw new HttpsError('invalid-argument', 'guildId must be a Discord id');
  }
  const actor = await verifyCallerToken(deps, caller, input.accessToken);
  const mine = (await myLinks(deps, actor.characterId)).filter(
    ({ link }) => link.guildId === input.guildId
  );
  if (mine.length === 0) return;
  const batch = deps.db.batch();
  mine.forEach(({ ref }) => batch.delete(ref));
  await batch.commit();
  const install = await installForGuild(deps.db, input.guildId);
  const app = install ? findDiscordApp(deps.apps, install.applicationId) : null;
  if (!install || !app) return;
  for (const { link } of mine) {
    const ok = await setRoles(deps, app, install, link.discordUserId, null);
    if (!ok) deps.log('Discord roles could not be removed on unlink', { guildId: link.guildId });
  }
}

export interface OfficerDiscordLink {
  discordUserId: string;
  characterId: number;
  role: DiscordRoleKey;
  linkedAt: number;
}

export async function listDiscordLinks(
  deps: DiscordLinkDeps,
  caller: Caller,
  call: BookCall
): Promise<OfficerDiscordLink[]> {
  await authorizeDirector(deps, caller, call);
  const install = (await installRef(deps.db, call.corporationId).get()).data() as
    DiscordInstall | undefined;
  if (!install) return [];
  const found = await linksOfGuild(deps.db, install.guildId).get();
  return found.docs
    .map((doc) => {
      const { discordUserId, characterId, role, linkedAt } = doc.data() as DiscordLink;
      return { discordUserId, characterId, role, linkedAt };
    })
    .sort((a, b) => a.linkedAt - b.linkedAt);
}
