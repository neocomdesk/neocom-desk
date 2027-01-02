import type { Firestore } from 'firebase-admin/firestore';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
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

const soleAccount = (accounts: readonly ServerAccount[]): ServerAccount | undefined =>
  new Set(accounts.map((a) => a.discordUserId)).size === 1 ? accounts[0] : undefined;

export function targetOf(
  link: Pick<PersonalLink, 'applicationId' | 'discordUserId'> | undefined,
  accounts: readonly ServerAccount[],
  apps: readonly DiscordApp[]
): { userId: string; app: DiscordApp } | undefined {
  if (link?.discordUserId !== undefined) {
    const app = findDiscordApp(apps, link.applicationId);
    return app ? { userId: link.discordUserId, app } : undefined;
  }
  const sole = soleAccount(accounts);
  return sole ? { userId: sole.discordUserId, app: sole.app } : undefined;
}

export async function deliveryTarget(deps: AccountDeps, link: PersonalLink) {
  if (link.discordUserId !== undefined) return targetOf(link, [], deps.apps);
  const accounts = await serverAccounts(deps, link.characterId, link.ownerHash);
  const target = targetOf(link, accounts, deps.apps);
  return target?.userId === link.serverUserId ? target : undefined;
}
