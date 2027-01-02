import {
  fleetOpKey,
  fleetOpMessage,
  fleetOpStartKey,
  fleetOpStartMessage,
  rsvpComponents,
  type FleetOpFacts,
} from './discordPostMessages.js';
import { communityFleetOpMessage } from './discordCommunityMessages.js';
import { communityTarget, postCommunityOnce } from './discordCommunityPost.js';
import { esiNames } from './esiNames.js';
import { srpSettingsRef } from './srpStore.js';
import { forEachInstall, resolveFeedTarget } from './discordInstallStore.js';
import { postOnce, wasPosted, type DiscordFeedDeps } from './discordOfficerPost.js';
import type { FleetOpHeader } from './fleetModel.js';
import { corporationOps, upcomingOps } from './fleetOpsDocs.js';
import { MINUTE_MS } from './timeConstants.js';

export const FLEET_START_LEAD_MS = 30 * MINUTE_MS;
export const FLEET_START_MIN_LEAD_MS = 5 * MINUTE_MS;

export type FleetOpDiscordPost = (
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null,
  bossName?: string
) => Promise<void>;

export function postableCorporation(
  header: FleetOpHeader,
  creatorCorporationId: number | null
): number | null {
  if (header.discordSkip === true || header.endedAt !== null) return null;
  if (header.audience.kind === 'corp') {
    const id = Number(header.audience.id);
    return Number.isInteger(id) && id > 0 ? id : null;
  }
  return header.audience.kind === 'alliance' ? creatorCorporationId : null;
}

type PostedOp = Pick<FleetOpHeader, 'name' | 'type' | 'startsAt' | 'formUp' | 'fits' | 'audience'>;
const NAMES_TIMEOUT_MS = 3000;

async function fleetOpFacts(
  deps: DiscordFeedDeps,
  corporationId: number | null,
  opId: string,
  op: PostedOp,
  bossName: string
): Promise<FleetOpFacts> {
  const typeIds = [...new Set(op.fits.map((fit) => fit.shipTypeId))];
  const [names, settings] = await Promise.all([
    esiNames(typeIds, deps.fetchImpl, NAMES_TIMEOUT_MS),
    op.audience.kind === 'corp' && corporationId !== null
      ? srpSettingsRef(deps.db, corporationId)
          .get()
          .catch(() => null)
      : null,
  ]);
  return {
    opId,
    name: op.name,
    type: op.type,
    startsAt: op.startsAt,
    formUp: op.formUp,
    bossName,
    hulls: typeIds.flatMap((id) => names.get(id) ?? []),
    hullTypeId: typeIds[0] ?? null,
    srp: settings === null ? null : settings.data()?.enabled === true,
  };
}

async function postToCommunity(
  deps: DiscordFeedDeps,
  opId: string,
  header: FleetOpHeader,
  bossName: string
): Promise<void> {
  if (header.discordSkip === true || header.endedAt !== null) return;
  const target = await communityTarget(deps, String(header.audience.id), 'fleetOps');
  if (!target) return;
  await postCommunityOnce(deps, target, 'fleetOps', fleetOpKey(opId), async () => ({
    ...communityFleetOpMessage(
      await fleetOpFacts(deps, null, opId, header, bossName),
      target.install.options,
      target.appUrl
    ),
    ...(header.takesSignUps ? { components: rsvpComponents(opId) } : {}),
  }));
}

export async function postFleetOpToDiscord(
  deps: DiscordFeedDeps,
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null,
  bossName = ''
): Promise<void> {
  if (header.audience.kind === 'community') {
    return postToCommunity(deps, opId, header, bossName);
  }
  const corporationId = postableCorporation(header, creatorCorporationId);
  if (corporationId === null) return;
  const target = await resolveFeedTarget(deps, corporationId, 'fleetOps');
  if (!target) return;
  if (await wasPosted(deps, corporationId, fleetOpKey(opId))) return;
  const { content, embeds } = fleetOpMessage(
    await fleetOpFacts(deps, corporationId, opId, header, bossName),
    target.appUrl
  );
  await postOnce(deps, target, 'fleetOps', fleetOpKey(opId), content, {
    embeds,
    ...(header.takesSignUps ? { components: rsvpComponents(opId) } : {}),
  });
}

export async function runFleetOpReminders(
  deps: DiscordFeedDeps
): Promise<{ corporations: number; reminded: number }> {
  let reminded = 0;
  const now = deps.now();
  const corporations = await forEachInstall(
    deps,
    { feed: 'fleetOps', failure: 'Discord Fleet Op reminder failed for a corporation' },
    async (target) => {
      const corporationId = target.install.corporationId;
      const due = upcomingOps(await corporationOps(deps.db, corporationId, now), now).filter(
        (op) =>
          op.startsAt <= now + FLEET_START_LEAD_MS &&
          op.startsAt >= now + FLEET_START_MIN_LEAD_MS &&
          op.discordSkip !== true
      );
      for (const op of due) {
        if (!(await wasPosted(deps, corporationId, fleetOpKey(op.id)))) continue;
        if (await wasPosted(deps, corporationId, fleetOpStartKey(op.id))) continue;
        const { content, embeds } = fleetOpStartMessage(
          await fleetOpFacts(deps, corporationId, op.id, op, op.bossName),
          target.appUrl
        );
        const outcome = await postOnce(deps, target, 'fleetOps', fleetOpStartKey(op.id), content, {
          embeds,
        });
        if (outcome === 'sent') reminded++;
      }
    }
  );
  return { corporations, reminded };
}
