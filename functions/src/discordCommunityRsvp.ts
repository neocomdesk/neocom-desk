import type { Firestore } from 'firebase-admin/firestore';
import { isCurrentMember } from './communitiesStore.js';
import { appUrlOf, type DiscordApp } from './discordApps.js';
import { discordEmbedsWithAnswers } from './discordCommunityMessages.js';
import { deferReply, ephemeralReply, type InteractionHandler } from './discordInteractions.js';
import { personalLinkHandler } from './discordLinkInteractions.js';
import { rsvpButtonHandler, rsvpReply, type MemberCommandDeps } from './discordMemberCommands.js';
import { personalLinksOfUser, type PersonalLink } from './discordPersonalLink.js';
import { parseRsvpId } from './discordPostMessages.js';
import { statusOf, type DiscordBot } from './discordRest.js';
import { listCollection, opRef } from './fleetOpsDocs.js';
import { answerFleetSignUp } from './fleetOpsStore.js';
import { uidForCharacter } from './verifyEveToken.js';

export const COMMUNITY_MEMBERS_ONLY = 'Only Members of this Community can answer.';

export interface RsvpDeps extends MemberCommandDeps, Pick<DiscordBot, 'rest' | 'log'> {
  linkKey: () => Buffer;
}

async function communityOf(db: Firestore, opId: string): Promise<string | null> {
  const audience = (await opRef(db, opId).get()).get('audience') as
    { kind?: unknown; id?: unknown } | undefined;
  return audience?.kind === 'community' && typeof audience.id === 'string' ? audience.id : null;
}

async function membersAmong(
  db: Firestore,
  communityId: string,
  links: readonly PersonalLink[]
): Promise<number[]> {
  const found = await Promise.all(
    links.map(async ({ characterId, ownerHash }) =>
      (await isCurrentMember(db, communityId, {
        uid: uidForCharacter(characterId),
        ownerHash,
      }))
        ? characterId
        : null
    )
  );
  return found.filter((id) => id !== null);
}

async function answerCounts(db: Firestore, opId: string) {
  const entries = await listCollection(opRef(db, opId), 'signup').get();
  const maybe = entries.docs.filter((doc) => doc.get('answer') === 'maybe').length;
  return { coming: entries.size - maybe, maybe };
}

async function showAnswers(
  deps: RsvpDeps,
  app: DiscordApp,
  opId: string,
  post: { channelId: string; messageId: string; embeds: readonly unknown[] }
): Promise<void> {
  try {
    await deps.rest(app, 'PATCH', `/channels/${post.channelId}/messages/${post.messageId}`, {
      embeds: discordEmbedsWithAnswers(post.embeds, await answerCounts(deps.db, opId)),
    });
  } catch (err) {
    deps.log('Discord RSVP count not shown', { opId, status: statusOf(err) });
  }
}

export function rsvpHandler(deps: RsvpDeps): InteractionHandler {
  const corporation = rsvpButtonHandler(deps);
  const offerLink = personalLinkHandler(
    deps,
    'To answer from Discord, open this link and log in with EVE, then press the button again.'
  );
  return async (interaction, app) => {
    const rsvp = parseRsvpId(interaction.data?.custom_id);
    const communityId = rsvp ? await communityOf(deps.db, rsvp.opId) : null;
    if (!rsvp || communityId === null) return corporation(interaction, app);
    const userId = (interaction.member?.user ?? interaction.user)?.id;
    const links = userId ? await personalLinksOfUser(deps.db, app.id, userId) : [];
    if (links.length === 0) return offerLink(interaction, app);
    return deferReply(async () => {
      const characterIds = await membersAmong(deps.db, communityId, links);
      if (characterIds.length === 0) return ephemeralReply(COMMUNITY_MEMBERS_ONLY);
      const outcome = await answerFleetSignUp(
        deps,
        rsvp.opId,
        characterIds,
        rsvp.answer === 'no' ? null : rsvp.answer
      );
      const { channel_id: channelId, message } = interaction;
      if ((outcome === 'answered' || outcome === 'removed') && channelId && message?.id) {
        await showAnswers(deps, app, rsvp.opId, {
          channelId,
          messageId: message.id,
          embeds: message.embeds ?? [],
        });
      }
      return ephemeralReply(
        rsvpReply(rsvp.answer, outcome, `${appUrlOf(app)}/fleets/${rsvp.opId}`)
      );
    });
  };
}
