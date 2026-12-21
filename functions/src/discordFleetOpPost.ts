import {
  fleetOpKey,
  fleetOpMessage,
  fleetOpStartKey,
  fleetOpStartMessage,
  rsvpComponents,
} from './discordPostMessages.js';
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
  creatorCorporationId: number | null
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

const fleetOpFacts = (
  opId: string,
  op: Pick<FleetOpHeader, 'name' | 'type' | 'startsAt' | 'formUp'>
) => ({ opId, name: op.name, type: op.type, startsAt: op.startsAt, formUp: op.formUp });

export async function postFleetOpToDiscord(
  deps: DiscordFeedDeps,
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null
): Promise<void> {
  const corporationId = postableCorporation(header, creatorCorporationId);
  if (corporationId === null) return;
  const target = await resolveFeedTarget(deps, corporationId, 'fleetOps');
  if (!target) return;
  await postOnce(
    deps,
    target,
    'fleetOps',
    fleetOpKey(opId),
    fleetOpMessage(fleetOpFacts(opId, header), target.appUrl),
    header.takesSignUps ? { components: rsvpComponents(opId) } : {}
  );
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
        const outcome = await postOnce(
          deps,
          target,
          'fleetOps',
          fleetOpStartKey(op.id),
          fleetOpStartMessage(fleetOpFacts(op.id, op), target.appUrl)
        );
        if (outcome === 'sent') reminded++;
      }
    }
  );
  return { corporations, reminded };
}
