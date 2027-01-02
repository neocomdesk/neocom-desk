import type { Firestore } from 'firebase-admin/firestore';
import type { DiscordCommunityChannels, DiscordCommunityOptions } from './discordCommunityModel.js';

export const DISCORD_COMMUNITY_INSTALLS = 'discordCommunityInstalls';
export const DISCORD_COMMUNITY_GUILDS = 'discordCommunityGuilds';
export const DISCORD_COMMUNITY_CLAIMS = 'discordCommunityClaims';

export interface CommunityConnector {
  uid: string;
  ownerHash: string;
  name: string;
}

export interface DiscordCommunityInstall {
  communityId: string;
  guildId: string;
  applicationId: string;
  guildName?: string;
  channels: DiscordCommunityChannels;
  options: DiscordCommunityOptions;
  connectedBy: CommunityConnector;
  connectedByDiscordUserId: string;
  connectedAt: number;
  updatedAt: number;
}

export interface DiscordCommunityClaim {
  communityId: string;
  applicationId: string;
  startedBy: CommunityConnector;
  createdAt: number;
  expiresAt: number;
}

export const communityInstallRef = (db: Firestore, communityId: string) =>
  db.collection(DISCORD_COMMUNITY_INSTALLS).doc(communityId);
export const communityGuildRef = (db: Firestore, guildId: string) =>
  db.collection(DISCORD_COMMUNITY_GUILDS).doc(guildId);
export const communityClaimRef = (db: Firestore, code: string) =>
  db.collection(DISCORD_COMMUNITY_CLAIMS).doc(code);

export async function communityInstallOf(
  db: Firestore,
  communityId: string
): Promise<DiscordCommunityInstall | null> {
  const snap = await communityInstallRef(db, communityId).get();
  return (snap.data() as DiscordCommunityInstall | undefined) ?? null;
}

export async function communityOfGuild(db: Firestore, guildId: string): Promise<string | null> {
  const communityId = (await communityGuildRef(db, guildId).get()).get('communityId');
  return typeof communityId === 'string' ? communityId : null;
}

export async function claimsOfCommunity(db: Firestore, communityId: string) {
  return (
    await db.collection(DISCORD_COMMUNITY_CLAIMS).where('communityId', '==', communityId).get()
  ).docs;
}

export async function deleteCommunityDiscord(db: Firestore, communityId: string): Promise<void> {
  const [install, claims] = await Promise.all([
    communityInstallOf(db, communityId),
    claimsOfCommunity(db, communityId),
  ]);
  const batch = db.batch();
  claims.forEach((doc) => batch.delete(doc.ref));
  if (install) {
    batch.delete(communityGuildRef(db, install.guildId));
    batch.delete(communityInstallRef(db, communityId));
  }
  await batch.commit();
}

export async function forgetCommunityConnector(
  db: Firestore,
  communityId: string,
  uid: string
): Promise<void> {
  const install = await communityInstallOf(db, communityId);
  const claims = await claimsOfCommunity(db, communityId);
  if (install?.connectedBy.uid === uid) await deleteCommunityDiscord(db, communityId);
  else {
    await Promise.all(
      claims
        .filter((doc) => (doc.data() as DiscordCommunityClaim).startedBy.uid === uid)
        .map((doc) => doc.ref.delete())
    );
  }
}
