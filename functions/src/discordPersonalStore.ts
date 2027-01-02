import type { DocumentReference } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { verifyCallerToken, type Caller } from './actorAuth.js';
import { appUrlOf, findDiscordApp, type DiscordApp } from './discordApps.js';
import { serverAccounts, soleAccount } from './discordDmAccounts.js';
import { sendPersonalDm } from './discordDmPush.js';
import { cleanName } from './discordFormat.js';
import type {
  DiscordAlertsSaved,
  DiscordAlertsState,
  DiscordDmCheck,
} from './discordInstallModel.js';
import type { DiscordLinkDeps } from './discordLinkStore.js';
import type { DiscordLinkPayload } from './discordLinkToken.js';
import {
  DISCORD_USED_LINKS,
  digestId,
  dmDeviceId,
  dmToken,
  personalLinkRef,
  personalLinksOf,
  removeDmRegistration,
  removePersonalData,
  type PersonalLink,
} from './discordPersonalLink.js';
import { statusOf } from './discordRest.js';
import { saveZoneWatch, parseZoneInput } from './discordZoneAlerts.js';
import { isPlainRecord } from './guards.js';
import { writeDeviceRegistration } from './projectionStore.js';
import { parseRegisterDeviceInput } from './registerDevice.js';

const MAX_DM_EVENTS = 60;
const MAX_EVENT_ID = 64;

interface Actor {
  characterId: number;
  claims: { name: string; ownerHash: string };
}

type HeldLink = Awaited<ReturnType<typeof personalLinksOf>>[number];

function greet(
  deps: DiscordLinkDeps,
  { app, userId }: { app: DiscordApp; userId: string },
  link: Pick<PersonalLink, 'characterId' | 'characterName'>,
  ref: DocumentReference | undefined
): Promise<boolean> {
  const content =
    `Linked to ${cleanName(link.characterName) || 'your Character'}. ` +
    `Choose which alerts arrive here: ${appUrlOf(app)}/settings/discord`;
  return sendPersonalDm(deps, { app, userId, content }, link, ref).then(
    (result) => result === 'sent'
  );
}

export async function linkPersonalAccount(
  deps: DiscordLinkDeps,
  actor: Actor,
  payload: DiscordLinkPayload,
  token: string
): Promise<boolean> {
  const app = findDiscordApp(deps.apps, payload.applicationId);
  if (!app) {
    throw new HttpsError('invalid-argument', 'That link is not right', { reason: 'bad-link' });
  }
  const ref = personalLinkRef(deps.db, payload.applicationId, actor.characterId);
  const used = deps.db.collection(DISCORD_USED_LINKS).doc(digestId(token));
  await deps.db.runTransaction(async (tx) => {
    if ((await tx.get(used)).exists) {
      throw new HttpsError('failed-precondition', 'That link was already used', {
        reason: 'link-expired',
      });
    }
    tx.create(used, { expiresAt: payload.expiresAt });
  });
  const docs = await personalLinksOf(deps.db, actor.characterId);
  const serverChoices = docs.filter(({ link }) => link.discordUserId === undefined);
  const previous = (docs.find((doc) => doc.ref.path === ref.path) ?? serverChoices[0])?.link;
  const sameAccount =
    (previous?.discordUserId ?? previous?.serverUserId) === payload.discordUserId &&
    previous?.ownerHash === actor.claims.ownerHash;
  if (previous && !sameAccount) await removePersonalData(deps.db, actor.characterId);
  const link: PersonalLink = {
    applicationId: payload.applicationId,
    discordUserId: payload.discordUserId,
    discordName: payload.discordName,
    characterId: actor.characterId,
    characterName: actor.claims.name,
    ownerHash: actor.claims.ownerHash,
    linkedAt: deps.now(),
    events: sameAccount ? previous.events : [],
  };
  await ref.set(link);
  await Promise.all(
    serverChoices.filter((doc) => doc.ref.path !== ref.path).map((doc) => doc.ref.delete())
  );
  return greet(deps, { app, userId: payload.discordUserId }, link, ref).catch(() => true);
}

const tokenOf = (data: unknown): string | undefined => {
  const value = isPlainRecord(data) ? data.accessToken : undefined;
  return typeof value === 'string' ? value : undefined;
};

async function dmView(deps: DiscordLinkDeps, caller: Caller, data: unknown) {
  const actor = await verifyCallerToken(deps, caller, tokenOf(data));
  const { characterId, claims } = actor;
  const [all, accounts] = await Promise.all([
    personalLinksOf(deps.db, characterId),
    serverAccounts(deps, characterId, claims.ownerHash),
  ]);
  const docs = all
    .filter(({ link }) => link.ownerHash === claims.ownerHash)
    .sort((a, b) => b.link.linkedAt - a.link.linkedAt);
  const personal = docs.find(({ link }) => link.discordUserId !== undefined);
  const sole = personal ? undefined : soleAccount(accounts);
  const userId = personal?.link.discordUserId ?? sole?.discordUserId;
  const app = personal ? findDiscordApp(deps.apps, personal.link.applicationId) : sole?.app;
  const held: HeldLink | undefined =
    personal ?? docs.find(({ link }) => userId !== undefined && link.serverUserId === userId);
  const recipient = userId !== undefined && app ? { userId, app } : undefined;
  return { actor, docs, accounts, personal, held, recipient };
}

const notLinked = () =>
  new HttpsError('failed-precondition', 'Discord is not linked', { reason: 'not-linked' });

async function accountName(deps: DiscordLinkDeps, app: DiscordApp, userId: string) {
  try {
    const user = await deps.rest(app, 'GET', `/users/${userId}`);
    return isPlainRecord(user) && typeof user.username === 'string' ? user.username : '';
  } catch (err) {
    deps.log('Discord account name not read', { status: statusOf(err) });
    return '';
  }
}

export async function getDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<DiscordAlertsState> {
  const { accounts, personal, held, recipient } = await dmView(deps, caller, data);
  const apps = new Map(accounts.map((a) => [a.discordUserId, a.app]));
  const names = new Map(
    await Promise.all(
      [...apps].map(async ([id, app]) => [id, await accountName(deps, app, id)] as const)
    )
  );
  return {
    recipient: recipient
      ? {
          name: personal?.link.discordName ?? names.get(recipient.userId) ?? '',
          personal: personal !== undefined,
        }
      : null,
    accounts: accounts.map(({ guildId, discordUserId }) => ({
      guildId,
      name: names.get(discordUserId) ?? '',
      receives: discordUserId === recipient?.userId,
    })),
    events: held?.link.events ?? [],
    refused: held?.link.refused !== undefined,
  };
}

function parseEvents(raw: unknown): string[] {
  if (
    !Array.isArray(raw) ||
    raw.length > MAX_DM_EVENTS ||
    !raw.every((id) => typeof id === 'string' && id.length > 0 && id.length <= MAX_EVENT_ID)
  ) {
    throw new HttpsError('invalid-argument', 'events must be a list of alert ids');
  }
  return [...new Set(raw as string[])].sort();
}

function parseUpload(characterId: number, data: Record<string, unknown>, nowMs: number) {
  try {
    return parseRegisterDeviceInput(
      {
        deviceId: 'dm',
        fcmToken: 'dm',
        quietHours: data.quietHours ?? null,
        routeRules: data.routeRules,
        characters: [
          {
            characterId,
            accessToken: data.accessToken,
            projectionRows: data.rows ?? [],
            serverEvents: data.serverEvents ?? [],
            serverInputs: data.serverInputs ?? {},
          },
        ],
      },
      nowMs
    );
  } catch (err) {
    throw new HttpsError('invalid-argument', err instanceof Error ? err.message : 'Bad request');
  }
}

async function saveChoices(
  deps: DiscordLinkDeps,
  { actor, docs, personal, held, recipient }: Awaited<ReturnType<typeof dmView>>,
  events: string[]
): Promise<void> {
  if (!recipient) throw notLinked();
  if (personal) {
    await Promise.all(
      docs.map(({ ref, link }) =>
        link.discordUserId === undefined ? ref.delete() : ref.update({ events })
      )
    );
    return;
  }
  if (events.length === 0) {
    await removePersonalData(deps.db, actor.characterId);
    return;
  }
  const ref = personalLinkRef(deps.db, recipient.app.id, actor.characterId);
  const kept = held?.ref.path === ref.path ? held.link : undefined;
  await ref.set({
    ...kept,
    applicationId: recipient.app.id,
    serverUserId: recipient.userId,
    characterId: actor.characterId,
    characterName: actor.claims.name,
    ownerHash: actor.claims.ownerHash,
    linkedAt: kept?.linkedAt ?? deps.now(),
    events,
  } satisfies PersonalLink);
  await Promise.all(docs.filter((doc) => doc.ref.path !== ref.path).map((doc) => doc.ref.delete()));
}

export async function saveDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<DiscordAlertsSaved> {
  const body = isPlainRecord(data) ? data : {};
  const chosen = body.events === undefined ? undefined : parseEvents(body.events);
  const view = await dmView(deps, caller, data);
  const { actor } = view;
  if (chosen) await saveChoices(deps, view, chosen);
  else if (!view.held) throw notLinked();
  const events = chosen ?? view.held!.link.events;
  if (events.length === 0) {
    await removeDmRegistration(deps.db, actor.characterId);
    return { events };
  }
  const input = parseUpload(actor.characterId, body, deps.now());
  const character = input.characters[0]!;
  const wanted = new Set(events);
  await writeDeviceRegistration(deps.db, {
    deviceId: dmDeviceId(actor.characterId),
    fcmToken: dmToken(actor.characterId),
    characterIds: [actor.characterId],
    projections:
      body.rows === undefined
        ? []
        : [
            {
              characterId: actor.characterId,
              rows: character.projectionRows.filter((row) => wanted.has(row.eventId)),
            },
          ],
    eveTypesByCharacter: {},
    serverEventsByCharacter: {
      [actor.characterId]: (character.serverEvents ?? []).filter((event) => wanted.has(event)),
    },
    serverInputsByCharacter: { [actor.characterId]: character.serverInputs ?? {} },
    quietHours: input.quietHours,
    routeRules: input.routeRules,
    now: deps.now(),
  });
  const zone = wanted.has('priceZoneEntered') ? body.zone : null;
  if (zone !== undefined) {
    await saveZoneWatch(deps.db, actor.characterId, parseZoneInput(zone));
  }
  return { events };
}

export async function testDiscordDm(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<DiscordDmCheck> {
  const { actor, held, recipient } = await dmView(deps, caller, data);
  if (!recipient) throw notLinked();
  const link = { characterId: actor.characterId, characterName: actor.claims.name };
  return { delivered: await greet(deps, recipient, link, held?.ref) };
}

export async function unlinkDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<void> {
  const actor = await verifyCallerToken(deps, caller, tokenOf(data));
  await removePersonalData(deps.db, actor.characterId);
}
