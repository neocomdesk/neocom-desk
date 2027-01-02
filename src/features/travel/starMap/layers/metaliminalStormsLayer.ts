import i18n from 'i18next';
import {
  STORM_COLORS,
  STORM_WEAK_KEY_COLOR,
  UNKNOWN_STORM_COLOR,
} from '@/engine/starMap/layerScales';
import {
  STORM_KINDS,
  type MetaliminalStorm,
  type SystemStorm,
} from '@/engine/starMap/metaliminalStorms';
import { loadStormReach, stormsText } from '../../stormData';
import { ageNote } from './layerParts';
import { FAINT_DOT } from './plain';
import { defineLayer } from './types';

const colorOf = ({ kind }: MetaliminalStorm) => (kind ? STORM_COLORS[kind] : UNKNOWN_STORM_COLOR);

export default defineLayer<readonly SystemStorm[]>({
  id: 'metaliminalStorms',
  order: 62,
  labelKey: 'travel.starMap.layer.metaliminalStorms',
  load: loadStormReach,
  dot: (_s, v) => {
    if (!v) return { fill: FAINT_DOT, r: 2 };
    const [{ storm, strength }] = v;
    return strength === 'strong'
      ? { fill: colorOf(storm), r: 4.5, glow: true }
      : { fill: null, ring: colorOf(storm), r: 4 };
  },
  figure: (_s, v) => (v ? { text: stormsText(v, i18n.t), color: colorOf(v[0].storm) } : null),
  noneKey: 'travel.starMap.storms.none',
  longFigure: true,
  nameIds: (data, systems) =>
    systems.filter((s) => data.values.get(s.id)?.some((hit) => hit.jumps === 0)).map((s) => s.id),
  legend: (data, t) => {
    const unknown = new Set(
      [...data.values.values()].flatMap((hits) =>
        hits.flatMap(({ storm }) => (storm.kind ? [] : [storm.name]))
      )
    );
    return [
      ...STORM_KINDS.map((kind) => ({
        color: STORM_COLORS[kind],
        label: t(
          kind === 'electric' ? 'travel.starMap.storms.electric' : `travel.storms.kind.${kind}`
        ),
      })),
      ...[...unknown].map((name) => ({ color: UNKNOWN_STORM_COLOR, label: name })),
      { color: STORM_WEAK_KEY_COLOR, ring: true, label: t('travel.starMap.storms.weakRing') },
    ];
  },
  ageNote: ageNote('travel.starMap.storms.source'),
});
