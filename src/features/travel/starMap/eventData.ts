import i18n from 'i18next';
import {
  EVENT_SIGHTING_WINDOW_MS,
  eventSightings,
  isEventLive,
  WINTER_NEXUS,
  type EventSighting,
} from '@/engine/starMap/gameEvents';
import { formatAge } from '@/lib/age';
import { fetchNpcCorporationKills } from '@/lib/zkillboardNpcKills';

export const winterNexusLive = () => isEventLive(WINTER_NEXUS, Date.now());

export async function loadWinterNexusSightings() {
  if (!winterNexusLive()) return { values: new Map<number, EventSighting>(), fetchedAt: null };
  const feed = await fetchNpcCorporationKills(
    WINTER_NEXUS.npcCorporationId,
    EVENT_SIGHTING_WINDOW_MS / 1000
  );
  if (feed === null) throw new Error('zKillboard is unavailable');
  return {
    values: eventSightings(feed.kills, WINTER_NEXUS, Date.now()),
    fetchedAt: feed.fetchedAt,
  };
}

export const sightingText = ({ losses, lastAt }: EventSighting) =>
  i18n.t('travel.starMap.sighting.figure', {
    count: losses,
    age: formatAge(Date.now() - lastAt, i18n.t),
  });
