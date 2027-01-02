import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { appUrlOf, type DiscordApp } from './discordApps.js';
import { deliveryTarget } from './discordDmAccounts.js';
import { cleanText } from './discordFormat.js';
import {
  DISCORD_DM_SENT,
  DISCORD_TOKEN_PREFIX,
  digestId,
  personalLinksOf,
  type PersonalLink,
} from './discordPersonalLink.js';
import {
  DiscordApiError,
  discordFailure,
  sendDirectMessage,
  statusOf,
  type DiscordBot,
} from './discordRest.js';
import type { PushSender } from './projectionStore.js';
import { HOUR_MS } from './timeConstants.js';

export const DM_REPEAT_WINDOW_MS = HOUR_MS;
export const REFUSED_RETRY_MS = HOUR_MS;

export interface DmPushDeps extends DiscordBot {
  db: Firestore;
  now: () => number;
}

export type DmResult = 'sent' | 'refused';

export async function sendPersonalDm(
  deps: DmPushDeps,
  { app, userId, content }: { app: DiscordApp; userId: string; content: string },
  link: Pick<PersonalLink, 'characterId' | 'channelId' | 'discordUserId'>,
  ref: DocumentReference | undefined
): Promise<DmResult> {
  try {
    const channelId = await sendDirectMessage(deps, app, userId, content, link.channelId);
    await ref?.update({
      ...(link.discordUserId !== undefined && { channelId }),
      refused: FieldValue.delete(),
    });
    return 'sent';
  } catch (err) {
    if (discordFailure(err) !== 'dm-closed') {
      deps.log('Discord DM failed', { characterId: link.characterId, status: statusOf(err) });
      throw err;
    }
    const code = err instanceof DiscordApiError ? (err.code ?? null) : null;
    await ref?.update({ refused: { at: deps.now(), code } });
    return 'refused';
  }
}

export function dmAlertContent(
  link: Pick<PersonalLink, 'characterName'>,
  data: Record<string, string>,
  appUrl: string
): string {
  const who = cleanText(link.characterName);
  const title = cleanText(data.title ?? '') || 'Neocom Desk';
  const heading = who ? `**${title}** (${who})` : `**${title}**`;
  return [heading, cleanText(data.body ?? ''), appUrl].filter(Boolean).join('\n');
}

const deadToken = () =>
  Object.assign(new Error('Discord Link is gone'), {
    code: 'messaging/registration-token-not-registered',
  });

async function claimDm(
  deps: DmPushDeps,
  link: PersonalLink,
  data: Record<string, string>
): Promise<DocumentReference | null> {
  const ref = deps.db
    .collection(DISCORD_DM_SENT)
    .doc(digestId(`${link.applicationId}:${link.characterId}:${data.occurrenceKey}`));
  return deps.db.runTransaction(async (tx) => {
    const held = (await tx.get(ref)).data();
    const now = deps.now();
    if (held && (held.fireAt === data.fireAt || now - (held.at as number) < DM_REPEAT_WINDOW_MS)) {
      return null;
    }
    tx.set(ref, { characterId: link.characterId, at: now, fireAt: data.fireAt ?? '' });
    return ref;
  });
}

async function deliverDm(deps: DmPushDeps, token: string, data: Record<string, string>) {
  const characterId = Number(token.slice(DISCORD_TOKEN_PREFIX.length));
  if (data.characterId !== String(characterId)) {
    deps.log('Discord DM dropped: Character does not match', { characterId });
    return;
  }
  const links = await personalLinksOf(deps.db, characterId);
  if (links.length === 0) throw deadToken();
  const named = links.some(({ link }) => link.discordUserId !== undefined);
  for (const { ref, link } of links) {
    if (named && link.discordUserId === undefined) continue;
    if (!link.events.includes(data.eventId ?? '')) continue;
    if (link.refused && deps.now() - link.refused.at < REFUSED_RETRY_MS) continue;
    const target = await deliveryTarget(deps, link);
    if (!target) {
      deps.log('Discord DM dropped: no account to send to', { characterId });
      continue;
    }
    const claim = await claimDm(deps, link, data);
    if (!claim) continue;
    try {
      const content = dmAlertContent(link, data, appUrlOf(target.app));
      await sendPersonalDm(deps, { ...target, content }, link, ref);
    } catch (err) {
      await claim.delete();
      throw err;
    }
  }
}

export function withDiscordDms<Message extends Parameters<PushSender['send']>[0]>(
  push: { send(message: Message): Promise<string> },
  deps: () => DmPushDeps
): { send(message: Message): Promise<string> } {
  let queue: Promise<unknown> = Promise.resolve();
  return {
    send(message) {
      if (!message.token.startsWith(DISCORD_TOKEN_PREFIX)) return push.send(message);
      const sent = queue.then(() => deliverDm(deps(), message.token, message.data));
      queue = sent.catch(() => undefined);
      return sent.then(() => 'discord');
    },
  };
}
