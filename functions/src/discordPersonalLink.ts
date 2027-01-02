import { createHash } from 'node:crypto';
import type { Firestore, WriteBatch } from 'firebase-admin/firestore';
import { commitInBatches } from './commitInBatches.js';
import { DEVICE_REGISTRATIONS_COLLECTION, PROJECTIONS_COLLECTION } from './projectionStore.js';

export const DISCORD_PERSONAL_LINKS = 'discordPersonalLinks';
export const DISCORD_USED_LINKS = 'discordUsedLinks';
export const DISCORD_DM_SENT = 'discordDmSent';
export const DISCORD_ZONE_WATCHES = 'discordZoneWatches';
export const DISCORD_DEVICE_PREFIX = 'discord-';
export const DISCORD_TOKEN_PREFIX = 'discord:';

export interface PersonalLink {
  applicationId: string;
  discordUserId?: string;
  discordName?: string;
  serverUserId?: string;
  characterId: number;
  characterName: string;
  ownerHash: string;
  linkedAt: number;
  events: string[];
  channelId?: string;
  refused?: { at: number; code: number | null };
}

export const dmDeviceId = (characterId: number): string => `${DISCORD_DEVICE_PREFIX}${characterId}`;
export const dmToken = (characterId: number): string => `${DISCORD_TOKEN_PREFIX}${characterId}`;

export const digestId = (value: string): string =>
  createHash('sha256').update(value).digest('base64url');

export const personalLinkRef = (db: Firestore, applicationId: string, characterId: number) =>
  db.collection(DISCORD_PERSONAL_LINKS).doc(`${applicationId}:${characterId}`);

export const personalLinksQuery = (db: Firestore, characterId: number) =>
  db.collection(DISCORD_PERSONAL_LINKS).where('characterId', '==', characterId);

export async function personalLinksOf(db: Firestore, characterId: number) {
  const found = await personalLinksQuery(db, characterId).get();
  return found.docs.map((doc) => ({ ref: doc.ref, link: doc.data() as PersonalLink }));
}

export async function personalLinksOfUser(
  db: Firestore,
  applicationId: string,
  discordUserId: string
): Promise<PersonalLink[]> {
  const found = await db
    .collection(DISCORD_PERSONAL_LINKS)
    .where('discordUserId', '==', discordUserId)
    .get();
  return found.docs
    .map((doc) => doc.data() as PersonalLink)
    .filter((link) => link.applicationId === applicationId);
}

export async function removeDmRegistration(db: Firestore, characterId: number): Promise<void> {
  const deviceId = dmDeviceId(characterId);
  const rows = await db
    .collection(PROJECTIONS_COLLECTION)
    .where('deviceId', '==', deviceId)
    .where('characterId', '==', characterId)
    .where('fired', '==', false)
    .get();
  await commitInBatches(db, [
    ...rows.docs.map((doc) => (batch: WriteBatch) => batch.delete(doc.ref)),
    (batch) => batch.delete(db.collection(DEVICE_REGISTRATIONS_COLLECTION).doc(deviceId)),
    (batch) => batch.delete(db.collection(DISCORD_ZONE_WATCHES).doc(String(characterId))),
  ]);
}

export async function removePersonalData(db: Firestore, characterId: number): Promise<void> {
  const [links, sent] = await Promise.all([
    personalLinksOf(db, characterId),
    db.collection(DISCORD_DM_SENT).where('characterId', '==', characterId).get(),
  ]);
  await removeDmRegistration(db, characterId);
  await commitInBatches(
    db,
    [...links.map(({ ref }) => ref), ...sent.docs.map((doc) => doc.ref)].map(
      (ref) => (batch: WriteBatch) => batch.delete(ref)
    )
  );
}

export async function removeSoldPersonalLinks(
  db: Firestore,
  characterId: number,
  ownerHash: string
): Promise<void> {
  const links = await personalLinksOf(db, characterId);
  if (links.some(({ link }) => link.ownerHash !== ownerHash)) {
    await removePersonalData(db, characterId);
  }
}
