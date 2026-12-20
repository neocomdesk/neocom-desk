import { fleetOpKey, fleetOpMessage } from './discordPostMessages.js';
import { postOnce, type OfficerPostDeps } from './discordOfficerPost.js';
import type { FleetOpHeader } from './fleetModel.js';

export interface FleetOpPostDeps extends OfficerPostDeps {
  appUrl: string;
}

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

export async function postFleetOpToDiscord(
  deps: FleetOpPostDeps,
  opId: string,
  header: FleetOpHeader,
  creatorCorporationId: number | null
): Promise<void> {
  const corporationId = postableCorporation(header, creatorCorporationId);
  if (corporationId === null) return;
  await postOnce(
    deps,
    corporationId,
    'fleetOps',
    fleetOpKey(opId),
    fleetOpMessage(
      {
        opId,
        name: header.name,
        type: header.type,
        startsAt: header.startsAt,
        formUp: header.formUp,
      },
      deps.appUrl
    )
  );
}
