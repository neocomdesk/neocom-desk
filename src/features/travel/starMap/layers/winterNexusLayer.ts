import { SIGHTING_COLORS } from '@/engine/starMap/layerScales';
import {
  latestSightingPerRegion,
  SIGHTING_FRESHNESS,
  sightingFreshness,
  type EventSighting,
  type SightingFreshness,
} from '@/engine/starMap/gameEvents';
import { loadWinterNexusSightings, sightingText, winterNexusLive } from '../eventData';
import { ageNote } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';

const RADIUS: Record<SightingFreshness, number> = { fresh: 5, recent: 4.5, older: 4 };

const freshnessOf = (v: EventSighting) => sightingFreshness(v.lastAt, Date.now());

export default defineLayer<EventSighting>({
  id: 'winterNexus',
  order: 65,
  labelKey: 'travel.starMap.layer.winterNexus',
  available: winterNexusLive,
  load: loadWinterNexusSightings,
  dot: (_s, v) => {
    if (!v) return { fill: FAINT_DOT, r: 2 };
    const freshness = freshnessOf(v);
    return {
      fill: SIGHTING_COLORS[freshness],
      r: RADIUS[freshness],
      glow: freshness !== 'older',
    };
  },
  figure: (_s, v) => (v ? { text: sightingText(v), color: SIGHTING_COLORS[freshnessOf(v)] } : null),
  badge: (_s, v) => (v ? { text: String(v.losses) } : null),
  noneKey: 'travel.starMap.sighting.none',
  nameIds: (data, systems) => latestSightingPerRegion(data.values, systems, Date.now()),
  legend: (_data, t) => [
    ...SIGHTING_FRESHNESS.map((freshness) => ({
      color: SIGHTING_COLORS[freshness],
      label: t(`travel.starMap.sighting.${freshness}`),
    })),
    { color: FAINT_DOT, label: t('travel.starMap.sighting.none') },
  ],
  ageNote: ageNote('travel.starMap.sighting.winterNexusNote'),
});
