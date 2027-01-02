import type { Firestore } from 'firebase-admin/firestore';
import { COMMUNITY_MEMBERS_COLLECTION } from './communities.js';
import { PLEDGES_COLLECTION, REQUESTS_COLLECTION } from './communityRequests.js';
import { communityRef, JOIN_REQUESTS_COLLECTION } from './communitiesStore.js';
import { appUrlOf, findDiscordApp, type DiscordApp } from './discordApps.js';
import {
  communityJoinMessage,
  communityRequestMessage,
  type RequestFacts,
} from './discordCommunityMessages.js';
import type { DiscordCommunityFeed } from './discordCommunityModel.js';
import { communityInstallOf, type DiscordCommunityInstall } from './discordCommunityRecords.js';
import { connectorStillAdmin } from './discordCommunityStore.js';
import { postBody, type DiscordMessage, type DiscordPostExtra } from './discordFormat.js';
import { claimAndSend, DISCORD_POSTS, type DiscordFeedDeps } from './discordOfficerPost.js';
import { postMessage, statusOf } from './discordRest.js';
import { isPlainRecord } from './guards.js';

export interface CommunityTarget {
  install: DiscordCommunityInstall;
  app: DiscordApp;
  appUrl: string;
  channelId: string;
}

export async function communityTarget(
  deps: DiscordFeedDeps,
  communityId: string,
  feed: DiscordCommunityFeed
): Promise<CommunityTarget | null> {
  const install = await communityInstallOf(deps.db, communityId);
  const channelId = install?.channels[feed];
  if (!install || !channelId) return null;
  const app = findDiscordApp(deps.apps, install.applicationId);
  if (!app || !(await connectorStillAdmin(deps.db, communityId, install.connectedBy))) return null;
  return { install, app, appUrl: appUrlOf(app), channelId };
}

const postRef = (db: Firestore, communityId: string, key: string) =>
  db.collection(DISCORD_POSTS).doc(`community_${communityId}_${key}`);

const messageBody = ({ content, embeds }: DiscordMessage) => ({ ...postBody(content), embeds });

export async function postCommunityOnce(
  deps: DiscordFeedDeps,
  target: CommunityTarget,
  feed: DiscordCommunityFeed,
  key: string,
  message: () => Promise<DiscordMessage & DiscordPostExtra> | (DiscordMessage & DiscordPostExtra)
): Promise<void> {
  const { communityId, guildId } = target.install;
  await claimAndSend(
    postRef(deps.db, communityId, key),
    { communityId, guildId, channelId: target.channelId, feed, key, at: deps.now() },
    async () => {
      const { content, ...extra } = await message();
      return postMessage(deps, target.app, target.channelId, content, extra);
    },
    () => deps.log('Discord Community claim not released', { communityId, feed })
  );
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

async function pledgesOf(db: Firestore, communityId: string, requestId: string) {
  const community = communityRef(db, communityId);
  const pledges = await community
    .collection(REQUESTS_COLLECTION)
    .doc(requestId)
    .collection(PLEDGES_COLLECTION)
    .get();
  const pledged = new Map<number, number>();
  for (const pledge of pledges.docs) {
    const lines: unknown = pledge.get('lines');
    for (const [index, line] of Object.entries(isPlainRecord(lines) ? lines : {})) {
      const quantity = isPlainRecord(line) ? Number(line.quantity) : 0;
      if (Number.isFinite(quantity)) {
        pledged.set(Number(index), (pledged.get(Number(index)) ?? 0) + quantity);
      }
    }
  }
  const members = await Promise.all(
    pledges.docs.map((pledge) =>
      community.collection(COMMUNITY_MEMBERS_COLLECTION).doc(pledge.id).get()
    )
  );
  const pledgers = members.map((member) => text(member.get('characterName'))).filter(Boolean);
  return { pledged, pledgers };
}

async function requestFacts(
  db: Firestore,
  communityId: string,
  requestId: string
): Promise<RequestFacts | null> {
  const community = communityRef(db, communityId);
  const [communitySnap, request] = await Promise.all([
    community.get(),
    community.collection(REQUESTS_COLLECTION).doc(requestId).get(),
  ]);
  const data = request.data();
  if (!data) return null;
  return {
    communityId,
    communityName: text(communitySnap.get('name')),
    requestId,
    ownerName: text(data.ownerName),
    location: text(data.location),
    lines: Array.isArray(data.lines) ? data.lines : [],
    standing: data.standing === true ? (data as NonNullable<RequestFacts['standing']>) : null,
    ...(await pledgesOf(db, communityId, requestId)),
  };
}

const requestKey = (requestId: string): string => `request-${requestId}`;

export async function postCommunityRequest(
  deps: DiscordFeedDeps,
  communityId: string,
  requestId: string
): Promise<void> {
  const target = await communityTarget(deps, communityId, 'requests');
  if (!target) return;
  const facts = await requestFacts(deps.db, communityId, requestId);
  if (!facts) return;
  await postCommunityOnce(deps, target, 'requests', requestKey(requestId), () =>
    communityRequestMessage(facts, target.install.options, target.appUrl)
  );
}

export async function updateCommunityRequestPost(
  deps: DiscordFeedDeps,
  communityId: string,
  requestId: string
): Promise<void> {
  const target = await communityTarget(deps, communityId, 'requests');
  if (!target || !target.install.options.pledges) return;
  const ref = postRef(deps.db, communityId, requestKey(requestId));
  const post = await ref.get();
  const messageId: unknown = post.get('messageId');
  if (typeof messageId !== 'string' || post.get('guildId') !== target.install.guildId) return;
  const facts = await requestFacts(deps.db, communityId, requestId);
  if (!facts || facts.standing) return;
  try {
    await deps.rest(
      target.app,
      'PATCH',
      `/channels/${post.get('channelId')}/messages/${messageId}`,
      messageBody(communityRequestMessage(facts, target.install.options, target.appUrl))
    );
    await ref.update({ at: deps.now() });
  } catch (err) {
    deps.log('Discord Community post not updated', { communityId, status: statusOf(err) });
  }
}

export async function postCommunityJoinRequest(
  deps: DiscordFeedDeps,
  communityId: string,
  uid: string,
  request: { characterName?: unknown; requestedAt?: unknown }
): Promise<void> {
  const target = await communityTarget(deps, communityId, 'joinRequests');
  if (!target) return;
  const name = text((await communityRef(deps.db, communityId).get()).get('name'));
  await postCommunityOnce(
    deps,
    target,
    'joinRequests',
    `join-${uid}-${String(request.requestedAt)}`,
    () =>
      communityJoinMessage(
        { communityId, communityName: name, characterName: text(request.characterName) },
        target.install.options,
        target.appUrl
      )
  );
}

export async function postCommunityChild(
  deps: () => DiscordFeedDeps,
  { communityId, collection, docId }: { communityId: string; collection: string; docId: string },
  data: Record<string, unknown>
): Promise<void> {
  if (collection === REQUESTS_COLLECTION) {
    await postCommunityRequest(deps(), communityId, docId);
  } else if (collection === JOIN_REQUESTS_COLLECTION) {
    await postCommunityJoinRequest(deps(), communityId, docId, data);
  }
}
