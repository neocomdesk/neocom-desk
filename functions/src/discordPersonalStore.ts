import { HttpsError } from 'firebase-functions/v2/https';
import { verifyCallerToken, type Caller } from './actorAuth.js';
import { appUrlOf, findDiscordApp } from './discordApps.js';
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

async function greet(
  deps: DiscordLinkDeps,
  ref: ReturnType<typeof personalLinkRef>,
  link: PersonalLink
): Promise<boolean> {
  const app = findDiscordApp(deps.apps, link.applicationId);
  if (!app) return false;
  const content =
    `Linked to ${cleanName(link.characterName) || 'your Character'}. ` +
    `Choose which alerts arrive here: ${appUrlOf(app)}/settings/discord`;
  return (await sendPersonalDm(deps, ref, link, app, content)) === 'sent';
}

export async function linkPersonalAccount(
  deps: DiscordLinkDeps,
  actor: Actor,
  payload: DiscordLinkPayload,
  token: string
): Promise<boolean> {
  if (!findDiscordApp(deps.apps, payload.applicationId)) {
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
  const previous = (await ref.get()).data() as PersonalLink | undefined;
  const sameAccount =
    previous?.discordUserId === payload.discordUserId &&
    previous.ownerHash === actor.claims.ownerHash;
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
  return greet(deps, ref, link).catch(() => true);
}

const tokenOf = (data: unknown): string | undefined => {
  const value = isPlainRecord(data) ? data.accessToken : undefined;
  return typeof value === 'string' ? value : undefined;
};

async function ownLinks(deps: DiscordLinkDeps, caller: Caller, data: unknown) {
  const actor = await verifyCallerToken(deps, caller, tokenOf(data));
  const links = (await personalLinksOf(deps.db, actor.characterId))
    .filter(({ link }) => link.ownerHash === actor.claims.ownerHash)
    .sort((a, b) => b.link.linkedAt - a.link.linkedAt);
  return { actor, links };
}

const notLinked = () =>
  new HttpsError('failed-precondition', 'Discord is not linked', { reason: 'not-linked' });

export async function getDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<DiscordAlertsState> {
  const { links } = await ownLinks(deps, caller, data);
  const newest = links[0]?.link;
  if (!newest) return { linked: false };
  return {
    linked: true,
    discordName: newest.discordName,
    events: newest.events,
    refused: newest.refused !== undefined,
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

export async function saveDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<DiscordAlertsSaved> {
  const body = isPlainRecord(data) ? data : {};
  const chosen = body.events === undefined ? undefined : parseEvents(body.events);
  const { actor, links } = await ownLinks(deps, caller, data);
  const newest = links[0];
  if (!newest) throw notLinked();
  if (chosen) await Promise.all(links.map(({ ref }) => ref.update({ events: chosen })));
  const events = chosen ?? newest.link.events;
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
  const { links } = await ownLinks(deps, caller, data);
  const newest = links[0];
  if (!newest) throw notLinked();
  return { delivered: await greet(deps, newest.ref, { ...newest.link, channelId: undefined }) };
}

export async function unlinkDiscordAlerts(
  deps: DiscordLinkDeps,
  caller: Caller,
  data: unknown
): Promise<void> {
  const actor = await verifyCallerToken(deps, caller, tokenOf(data));
  await removePersonalData(deps.db, actor.characterId);
}
