import type { Firestore } from 'firebase-admin/firestore';
import type { DiscordApp } from './discordApps.js';
import { findDiscordApp } from './discordApps.js';
import { installedCorporationIds } from './discordOfficerPost.js';
import { cleanName } from './discordOfficerFeed.js';
import { esiNames } from './discordOfficerRun.js';
import { installRef, linksOfGuild } from './discordInstallStore.js';
import type { DiscordInstall, DiscordRoleKey } from './discordInstallTypes.js';
import {
  linkedRole,
  noteOfficers,
  setRoles,
  type DiscordLink,
  type DiscordLinkDeps,
} from './discordLinkStore.js';
import { PLAYERS_COLLECTION, PLAYER_CHARACTERS_COLLECTION } from './playerLayerStore.js';
import type { PlayerCharacterDoc, PlayerDoc } from './playerLayer.js';
import { isFiniteNumber } from './guards.js';

export type DiscordRoleSyncDeps = Pick<
  DiscordLinkDeps,
  'db' | 'now' | 'apps' | 'rest' | 'log' | 'affiliations'
> & { fetchImpl?: typeof fetch };

export interface DiscordRoleSyncSummary {
  guilds: number;
  checked: number;
  changed: number;
  left: number;
}

const ROLE_LABEL: Record<DiscordRoleKey, string> = {
  corpMember: 'a corporation member',
  guestMiner: 'a Guest Miner',
  public: 'Public',
};

async function characterGroup(db: Firestore, characterId: number): Promise<number[]> {
  const link = (
    await db.collection(PLAYER_CHARACTERS_COLLECTION).doc(String(characterId)).get()
  ).data() as PlayerCharacterDoc | undefined;
  if (!link) return [characterId];
  const player = (await db.collection(PLAYERS_COLLECTION).doc(link.playerId).get()).data() as
    PlayerDoc | undefined;
  return [...new Set([characterId, ...(player?.characterIds ?? [])])];
}

async function syncGuild(
  deps: DiscordRoleSyncDeps,
  app: DiscordApp,
  install: DiscordInstall,
  summary: DiscordRoleSyncSummary
): Promise<void> {
  const found = await linksOfGuild(deps.db, install.guildId).get();
  const links = found.docs.map((doc) => ({ ref: doc.ref, link: doc.data() as DiscordLink }));
  const groups = await Promise.all(
    links.map(({ link }) => characterGroup(deps.db, link.characterId))
  );
  const affiliated = await deps.affiliations([...new Set(groups.flat())]);
  const known = {
    db: deps.db,
    affiliations: async (ids: readonly number[]) =>
      new Map(
        ids.flatMap((id) => (affiliated.has(id) ? [[id, affiliated.get(id)!] as const] : []))
      ),
  };
  const left: { link: DiscordLink; role: DiscordRoleKey }[] = [];
  for (const [index, { ref, link }] of links.entries()) {
    const group = groups[index]!;
    if (!group.some((id) => affiliated.has(id))) continue;
    summary.checked++;
    try {
      const role = await linkedRole(known, install.corporationId, group);
      if (role === link.role) continue;
      const outcome = await setRoles(deps, app, install, link.discordUserId, role);
      if (outcome !== 'done') continue;
      await ref.update({ role });
      summary.changed++;
      if (link.role === 'corpMember') left.push({ link, role });
    } catch (err) {
      deps.log('Discord role sync failed for a link', {
        guildId: install.guildId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  summary.left += left.length;
  if (left.length === 0) return;
  const names = await esiNames(
    left.map(({ link }) => link.characterId),
    deps.fetchImpl
  );
  const lines = left.map(({ link, role }) => {
    const name = cleanName(names.get(link.characterId) ?? '') || 'A pilot';
    return `${name} (<@${link.discordUserId}>) left the corporation and is now ${ROLE_LABEL[role]}.`;
  });
  await noteOfficers(deps, app, install, lines.join('\n'));
}

export async function runDiscordRoleSync(
  deps: DiscordRoleSyncDeps
): Promise<DiscordRoleSyncSummary> {
  const summary: DiscordRoleSyncSummary = { guilds: 0, checked: 0, changed: 0, left: 0 };
  for (const corporationId of await installedCorporationIds(deps.db)) {
    if (!isFiniteNumber(corporationId)) continue;
    try {
      const install = (await installRef(deps.db, corporationId).get()).data() as
        DiscordInstall | undefined;
      const app = install ? findDiscordApp(deps.apps, install.applicationId) : null;
      if (!install || !app) continue;
      summary.guilds++;
      await syncGuild(deps, app, install, summary);
    } catch (err) {
      deps.log('Discord role sync failed for a corporation', {
        corporationId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  return summary;
}
