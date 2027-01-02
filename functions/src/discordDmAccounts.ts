import type { Firestore } from 'firebase-admin/firestore';
import type { DiscordApp } from './discordApps.js';
import { botFor, installOfGuild } from './discordInstallStore.js';
import { DISCORD_LINKS } from './discordInstallTypes.js';
import type { DiscordLink } from './discordLinkStore.js';
import type { PersonalLink } from './discordPersonalLink.js';

export interface AccountDeps {
  db: Firestore;
  apps: readonly DiscordApp[];
}

export interface ServerAccount {
  guildId: string;
  discordUserId: string;
  app: DiscordApp;
}

export const linkIsCurrent = (link: DiscordLink): link is DiscordLink & { ownerHash: string } =>
  typeof link.ownerHash === 'string' && link.ownerChanged !== true;

export async function serverAccounts(
  deps: AccountDeps,
  characterId: number,
  ownerHash: string
): Promise<ServerAccount[]> {
  const found = await deps.db
    .collection(DISCORD_LINKS)
    .where('characterId', '==', characterId)
    .get();
  const links = found.docs
    .map((doc) => doc.data() as DiscordLink)
    .filter((link) => linkIsCurrent(link) && link.ownerHash === ownerHash)
    .sort((a, b) => a.linkedAt - b.linkedAt);
  const accounts = await Promise.all(
    links.map(async ({ guildId, discordUserId }) => {
      const install = await installOfGuild(deps.db, guildId);
      const app = install ? botFor(deps.apps, install) : null;
      return app ? { guildId, discordUserId, app } : null;
    })
  );
  return accounts.filter((account) => account !== null);
}

export const soleAccount = (accounts: readonly ServerAccount[]): ServerAccount | undefined =>
  new Set(accounts.map((a) => a.discordUserId)).size === 1 ? accounts[0] : undefined;

export async function recipientOf(
  deps: AccountDeps,
  link: PersonalLink
): Promise<string | undefined> {
  if (link.discordUserId !== undefined) return link.discordUserId;
  const sole = soleAccount(await serverAccounts(deps, link.characterId, link.ownerHash));
  return sole?.discordUserId === link.serverUserId ? sole?.discordUserId : undefined;
}
