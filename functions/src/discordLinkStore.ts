import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { verifyCallerToken, type Caller } from './actorAuth.js';
import { BILLED_BY_COLLECTION, type BookCall } from './corpTaxBook.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import {
  authorizeDirector,
  guildRef,
  installForGuild,
  installRef,
  linksOfGuild,
  type DiscordInstallDeps,
} from './discordInstallStore.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import {
  isSnowflake,
  type DiscordInstall,
  type DiscordLinkPreview,
  type DiscordLinkResult,
  type DiscordRoleKey,
  type DmKind,
  type DmOff,
  type MyDiscordLink,
} from './discordInstallModel.js';
import { decideDiscordRole, discordNick, roleChanges } from './discordLinkRoles.js';
import { readDiscordLinkToken, type DiscordLinkPayload } from './discordLinkToken.js';
import { dmOffOf, isDmKind } from './discordDmQueue.js';
import { cleanName, postBody } from './discordFormat.js';
import { DiscordApiError } from './discordRest.js';
import { isPlainRecord } from './guards.js';
import { PLAYERS_COLLECTION, PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import type { PlayerCharacterDoc, PlayerDoc } from './playerLayer.js';
import type { AffiliationLookup } from './sharedPopsEsi.js';
import { uidForCharacter } from './verifyEveToken.js';
import { ensureLabelledVettingInvite, vettingInviteIsLive } from './vettingStore.js';

export const VETTING_INVITE_LABEL = 'Discord';

export interface DiscordLink {
  guildId: string;
  discordUserId: string;
  characterId: number;
  ownerHash?: string;
  ownerChanged?: true;
  role: DiscordRoleKey;
  linkedAt: number;
  missedRuns?: number;
  lastTaxAt?: number;
  dmOff?: Partial<DmOff>;
}

export const linkIsCurrent = (link: DiscordLink): link is DiscordLink & { ownerHash: string } =>
  typeof link.ownerHash === 'string' && link.ownerChanged !== true;

export async function linkGroup(db: Firestore, link: DiscordLink): Promise<number[] | null> {
  return linkIsCurrent(link) ? provenGroup(db, link.characterId, link.ownerHash) : null;
}

export async function noteDiscordOwner(
  db: Firestore,
  characterId: number,
  ownerHash: string
): Promise<number> {
  const found = await db.collection(DISCORD_LINKS).where('characterId', '==', characterId).get();
  const sold = found.docs.filter((doc) => {
    const link = doc.data() as DiscordLink;
    return link.ownerChanged !== true && link.ownerHash !== ownerHash;
  });
  if (sold.length === 0) return 0;
  const batch = db.batch();
  sold.forEach((doc) => batch.update(doc.ref, { ownerChanged: true }));
  await batch.commit();
  return sold.length;
}

export interface DiscordLinkDeps extends DiscordInstallDeps {
  linkKey: () => Buffer;
  affiliations: AffiliationLookup;
}

export const linkRef = (db: Firestore, guildId: string, discordUserId: string) =>
  db.collection(DISCORD_LINKS).doc(`${guildId}:${discordUserId}`);

export async function readDiscordLink(
  db: Firestore,
  guildId: string,
  discordUserId: string
): Promise<DiscordLink | null> {
  const snap = await linkRef(db, guildId, discordUserId).get();
  return snap.exists ? (snap.data() as DiscordLink) : null;
}

const noInstall = () =>
  new HttpsError('failed-precondition', 'That server is no longer connected', {
    reason: 'no-install',
  });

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
  if (!install || !app || install.applicationId !== payload.applicationId) throw noInstall();
  return { install, app, guildName: install.guildName ?? payload.guildName };
}

export async function previewDiscordLink(
  deps: DiscordLinkDeps,
  token: unknown
): Promise<DiscordLinkPreview> {
  const payload = readToken(deps, token);
  const { guildName } = await installFor(deps, payload);
  return { discordName: payload.discordName, guildName, expiresAt: payload.expiresAt };
}

export async function provenGroup(
  db: Firestore,
  characterId: number,
  ownerHash: string | null
): Promise<number[]> {
  const link = (
    await db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(characterId)).get()
  ).data() as PlayerCharacterDoc | undefined;
  if (!link || (ownerHash !== null && link.ownerHash !== ownerHash)) return [characterId];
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

export type DiscordMemberDeps = Pick<DiscordLinkDeps, 'rest' | 'log'>;

export async function noteOfficers(
  deps: DiscordMemberDeps,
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
    .rest(app, 'POST', `/channels/${channel}/messages`, postBody(content))
    .catch((err: unknown) =>
      deps.log('Discord officer note failed', {
        guildId: install.guildId,
        status: err instanceof DiscordApiError ? err.status : undefined,
      })
    );
}

export type StepOutcome = 'done' | 'denied' | 'failed';

async function memberStep(
  deps: DiscordMemberDeps,
  guildId: string,
  step: () => Promise<unknown>
): Promise<StepOutcome> {
  try {
    await step();
    return 'done';
  } catch (err) {
    const status = err instanceof DiscordApiError ? err.status : undefined;
    deps.log('Discord member update failed', { guildId, status });
    return status === 403 ? 'denied' : 'failed';
  }
}

const worst = (outcomes: readonly StepOutcome[]): StepOutcome =>
  outcomes.includes('denied') ? 'denied' : outcomes.includes('failed') ? 'failed' : 'done';

export async function setRoles(
  deps: DiscordMemberDeps,
  app: DiscordApp,
  install: DiscordInstall,
  discordUserId: string,
  role: DiscordRoleKey | null
): Promise<StepOutcome> {
  const member = `/guilds/${install.guildId}/members/${discordUserId}`;
  const { add, remove } = roleChanges(install.roles, role);
  const steps = [
    ...add.map((id) => () => deps.rest(app, 'PUT', `${member}/roles/${id}`)),
    ...remove.map((id) => () => deps.rest(app, 'DELETE', `${member}/roles/${id}`)),
  ];
  return worst(await Promise.all(steps.map((step) => memberStep(deps, install.guildId, step))));
}

async function writeLink(
  deps: DiscordLinkDeps,
  install: DiscordInstall,
  link: DiscordLink
): Promise<string[]> {
  return deps.db.runTransaction(async (tx) => {
    const guild = (await tx.get(guildRef(deps.db, link.guildId))).data();
    if (guild?.corporationId !== install.corporationId) throw noInstall();
    const same = await tx.get(
      linksOfGuild(deps.db, link.guildId).where('characterId', '==', link.characterId)
    );
    const displaced = same.docs.filter(
      (doc) => (doc.data() as DiscordLink).discordUserId !== link.discordUserId
    );
    const ref = linkRef(deps.db, link.guildId, link.discordUserId);
    const held = (await tx.get(ref)).data() as DiscordLink | undefined;
    displaced.forEach((doc) => tx.delete(doc.ref));
    tx.set(ref, held?.dmOff ? { ...link, dmOff: held.dmOff } : link);
    return displaced.map((doc) => (doc.data() as DiscordLink).discordUserId);
  });
}

async function discordVettingInvite(
  deps: DiscordLinkDeps,
  install: DiscordInstall
): Promise<DiscordLinkResult['apply']> {
  const corporationId = install.corporationId;
  const remembered = install.vettingInviteCode;
  if (remembered !== undefined) {
    return (await vettingInviteIsLive(deps.db, corporationId, remembered))
      ? { corporationId, invite: remembered }
      : null;
  }
  const invite = await ensureLabelledVettingInvite(deps.db, install.corporationId, {
    label: VETTING_INVITE_LABEL,
    createdBy: install.startedBy,
    now: deps.now(),
  });
  if (invite.status !== 'open') return null;
  if (invite.code !== null) {
    await installRef(deps.db, install.corporationId)
      .update({ vettingInviteCode: invite.code })
      .catch(() =>
        deps.log('Discord vetting invite was not remembered', { guildId: install.guildId })
      );
  }
  return { corporationId, invite: invite.code };
}

export async function linkDiscordAccount(
  deps: DiscordLinkDeps,
  caller: Caller,
  input: { accessToken: string | undefined; token: unknown }
): Promise<DiscordLinkResult> {
  const actor = await verifyCallerToken(deps, caller, input.accessToken);
  const payload = readToken(deps, input.token);
  const { install, app, guildName } = await installFor(deps, payload);
  const characterIds = await provenGroup(deps.db, actor.characterId, actor.claims.ownerHash);
  const role = await linkedRole(deps, install.corporationId, characterIds);
  const link: DiscordLink = {
    guildId: install.guildId,
    discordUserId: payload.discordUserId,
    characterId: actor.characterId,
    ownerHash: actor.claims.ownerHash,
    role,
    linkedAt: deps.now(),
  };
  const displaced = await writeLink(deps, install, link);
  const name = actor.claims.name;
  if (displaced.length > 0) {
    const outcomes = await Promise.all(
      displaced.map((id) => setRoles(deps, app, install, id, null))
    );
    const stuck = displaced.filter((_, index) => outcomes[index] !== 'done');
    await noteOfficers(
      deps,
      app,
      install,
      `${displaced.map((id) => `<@${id}>`).join(', ')} lost the link to ${cleanName(name) || 'a Character'}: ` +
        `<@${payload.discordUserId}> linked it now. One Discord account per Character.` +
        (stuck.length > 0
          ? ` I could not take the roles from ${stuck.map((id) => `<@${id}>`).join(', ')}: move my role above theirs and remove them by hand.`
          : '')
    );
  }
  const [renamed, roleSet] = await Promise.all([
    memberStep(deps, install.guildId, () =>
      deps.rest(app, 'PATCH', `/guilds/${install.guildId}/members/${payload.discordUserId}`, {
        nick: discordNick(name),
      })
    ),
    setRoles(deps, app, install, payload.discordUserId, role),
  ]);
  if (renamed === 'denied' || roleSet === 'denied') {
    const missed = [renamed === 'denied' && 'rename', roleSet === 'denied' && 'set the role of']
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
  const apply =
    role !== 'corpMember' && install.features.vettingInvite
      ? await discordVettingInvite(deps, install)
      : null;
  return { guildName, role, renamed: renamed === 'done', roleSet: roleSet === 'done', apply };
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
  const links = (await myLinks(deps, actor.characterId)).filter(({ link }) => linkIsCurrent(link));
  const guildIds = [...new Set(links.map(({ link }) => link.guildId))];
  const installs = new Map(
    await Promise.all(guildIds.map(async (id) => [id, await installForGuild(deps.db, id)] as const))
  );
  return links
    .map(({ link }) => ({
      guildId: link.guildId,
      guildName: installs.get(link.guildId)?.guildName ?? '',
      role: link.role,
      linkedAt: link.linkedAt,
      dmOff: dmOffOf(link.dmOff),
    }))
    .sort((a, b) => a.linkedAt - b.linkedAt);
}

export interface DiscordDmOffInput {
  accessToken: string | undefined;
  guildId: unknown;
  kind: unknown;
  off: unknown;
}

export function parseDiscordDmOffInput(data: unknown): DiscordDmOffInput {
  const d = isPlainRecord(data) ? data : {};
  return {
    accessToken: typeof d.accessToken === 'string' ? d.accessToken : undefined,
    guildId: d.guildId,
    kind: d.kind,
    off: d.off,
  };
}

export async function setDiscordDmOff(
  deps: DiscordLinkDeps,
  caller: Caller,
  input: DiscordDmOffInput
): Promise<void> {
  if (!isSnowflake(input.guildId)) {
    throw new HttpsError('invalid-argument', 'guildId must be a Discord id');
  }
  if (!isDmKind(input.kind) || typeof input.off !== 'boolean') {
    throw new HttpsError('invalid-argument', 'kind and off are required');
  }
  const kind: DmKind = input.kind;
  const actor = await verifyCallerToken(deps, caller, input.accessToken);
  const mine = (await myLinks(deps, actor.characterId)).filter(
    ({ link }) => link.guildId === input.guildId
  );
  if (mine.length === 0) {
    throw new HttpsError('not-found', 'That server is not linked', { reason: 'not-linked' });
  }
  const batch = deps.db.batch();
  mine.forEach(({ ref }) => batch.update(ref, { [`dmOff.${kind}`]: input.off }));
  await batch.commit();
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
  await Promise.all(mine.map(({ link }) => setRoles(deps, app, install, link.discordUserId, null)));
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
