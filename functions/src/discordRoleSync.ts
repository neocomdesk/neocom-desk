import { FieldValue, type DocumentReference } from 'firebase-admin/firestore';
import type { DiscordApp } from './discordApps.js';
import { findDiscordApp } from './discordApps.js';
import { installedCorporationIds } from './discordOfficerPost.js';
import { cleanName } from './discordFormat.js';
import { esiNames } from './fleetOpsEsi.js';
import { installRef, linksOfGuild } from './discordInstallStore.js';
import type { DiscordInstall, DiscordRoleKey } from './discordInstallModel.js';
import {
  linkedRole,
  linkGroup,
  linkIsCurrent,
  noteOfficers,
  setRoles,
  type DiscordLink,
  type DiscordLinkDeps,
} from './discordLinkStore.js';
import { MISSED_RUNS_LIMIT, nextLinkStep } from './discordLinkRoles.js';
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
  gone: number;
  unlinked: number;
}

const ROLE_LABEL: Record<DiscordRoleKey, string> = {
  corpMember: 'a corporation member',
  guestMiner: 'a Guest Miner',
  public: 'Public',
};

type LinkRow = { ref: DocumentReference; link: DiscordLink };

async function dropUnowned(
  deps: DiscordRoleSyncDeps,
  app: DiscordApp,
  install: DiscordInstall,
  rows: readonly LinkRow[],
  summary: DiscordRoleSyncSummary
): Promise<void> {
  if (rows.length === 0) return;
  const outcomes = await Promise.all(
    rows.map(async ({ ref, link }) => {
      const outcome = await setRoles(deps, app, install, link.discordUserId, null);
      if (outcome === 'done') await ref.delete();
      return { user: `<@${link.discordUserId}>`, removed: outcome === 'done' };
    })
  );
  const removed = outcomes.filter((o) => o.removed).map((o) => o.user);
  const kept = outcomes.filter((o) => !o.removed).map((o) => o.user);
  summary.unlinked += removed.length;
  const lines = [
    ...(removed.length > 0
      ? [
          `I removed the links of ${removed.join(', ')}: their Character changed owner, or the link is from before owners were checked. They can link again.`,
        ]
      : []),
    ...(kept.length > 0
      ? [
          `I could not take the roles from ${kept.join(', ')}, whose Character changed owner. Move my role above theirs; I will try again next hour.`,
        ]
      : []),
  ];
  await noteOfficers(deps, app, install, lines.join('\n'));
}

async function syncGuild(
  deps: DiscordRoleSyncDeps,
  app: DiscordApp,
  install: DiscordInstall,
  summary: DiscordRoleSyncSummary
): Promise<void> {
  const found = await linksOfGuild(deps.db, install.guildId).get();
  const rows = found.docs.map((doc) => ({ ref: doc.ref, link: doc.data() as DiscordLink }));
  await dropUnowned(
    deps,
    app,
    install,
    rows.filter(({ link }) => !linkIsCurrent(link)),
    summary
  );
  const links = rows.filter(({ link }) => linkIsCurrent(link));
  const groups = await Promise.all(
    links.map(async ({ link }) => (await linkGroup(deps.db, link)) ?? [])
  );
  const affiliated = await deps.affiliations([...new Set(groups.flat())]);
  const known = {
    db: deps.db,
    affiliations: async (ids: readonly number[]) =>
      new Map(
        ids.flatMap((id) => (affiliated.has(id) ? [[id, affiliated.get(id)!] as const] : []))
      ),
  };
  const changes: { link: DiscordLink; role: DiscordRoleKey; why: 'left' | 'gone' }[] = [];
  for (const [index, { ref, link }] of links.entries()) {
    try {
      const isFound = affiliated.has(link.characterId);
      if (isFound) summary.checked++;
      const found = isFound ? await linkedRole(known, install.corporationId, groups[index]!) : null;
      const step = nextLinkStep(link, found);
      if (step.kind === 'skip') continue;
      if (step.kind === 'count') {
        await ref.update({ missedRuns: step.missedRuns });
        continue;
      }
      if (step.kind === 'clear') {
        await ref.update({ missedRuns: FieldValue.delete() });
        continue;
      }
      const outcome = await setRoles(deps, app, install, link.discordUserId, step.role);
      if (outcome !== 'done') continue;
      await ref.update({
        role: step.role,
        missedRuns: step.missedRuns > 0 ? step.missedRuns : FieldValue.delete(),
      });
      summary.changed++;
      if (step.why === 'gone') summary.gone++;
      if (step.why === 'left') summary.left++;
      if (step.why !== null) changes.push({ link, role: step.role, why: step.why });
    } catch (err) {
      deps.log('Discord role sync failed for a link', {
        guildId: install.guildId,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }
  if (changes.length === 0) return;
  const names = await esiNames(
    changes.map(({ link }) => link.characterId),
    deps.fetchImpl
  );
  const lines = changes.map(({ link, role, why }) => {
    const name = cleanName(names.get(link.characterId) ?? '') || 'A pilot';
    const what =
      why === 'gone'
        ? `could not be found in EVE ${MISSED_RUNS_LIMIT} times in a row`
        : 'left the corporation';
    return `${name} (<@${link.discordUserId}>) ${what} and is now ${ROLE_LABEL[role]}.`;
  });
  await noteOfficers(deps, app, install, lines.join('\n'));
}

export async function runDiscordRoleSync(
  deps: DiscordRoleSyncDeps
): Promise<DiscordRoleSyncSummary> {
  const summary: DiscordRoleSyncSummary = {
    guilds: 0,
    checked: 0,
    changed: 0,
    left: 0,
    gone: 0,
    unlinked: 0,
  };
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
