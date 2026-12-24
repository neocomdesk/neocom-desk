import i18n from 'i18next';
import {
  captureQuarters,
  isHot,
  shownContested,
  type WarRow,
} from '@/engine/factionWarfare/warzone';
import {
  isCorrupted,
  isSuppressed,
  type InsurgencySystem,
} from '@/engine/factionWarfare/warfareDoc';
import { FW_COLORS } from '@/engine/starMap/layerScales';
import { DANGER_COLOR, TEXT, TEXT_DIM } from '../starMap/canvasKit';
import { defineLayer, type DotStyle } from '../starMap/layers/types';

export const SUPPRESSED_COLOR = '#57c7f4';
const DOT = 4;
const WON_DOT = 7;
const NO_LOAD = () => Promise.reject(new Error('values are passed in'));

const nearing = (fill: string, ring: string, percent: number): DotStyle => {
  const quarters = captureQuarters(percent);
  return quarters === 0 ? { fill, r: DOT } : { fill, r: DOT, ring, arc: quarters / 4 };
};
const won = (fill: string, ring: string): DotStyle => ({ fill, r: WON_DOT, ring });

export const contestedText = (row: WarRow) =>
  row.vulnerable ? i18n.t('travel.starMap.vulnerable') : `${shownContested(row)}%`;

const corruptionText = (system: InsurgencySystem) => {
  if (isSuppressed(system)) return i18n.t('travel.factionWarfare.suppressed');
  if (isCorrupted(system)) return i18n.t('travel.factionWarfare.corrupted');
  return `${Math.floor(system.corruptionPercent)}%`;
};

export const WAR_LAYER = defineLayer<WarRow>({
  id: 'warzone',
  order: 0,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: NO_LOAD,
  dot: (_s, row) => {
    if (!row) return { fill: null, r: DOT };
    const color = FW_COLORS[row.faction];
    return row.vulnerable ? won(color, TEXT) : nearing(color, color, row.contested);
  },
  figure: (_s, row) => (row && isHot(row) ? { text: contestedText(row), color: TEXT } : null),
  nameIds: (data) =>
    [...data.values.values()]
      .filter((row) => isHot(row as WarRow))
      .map((row) => (row as WarRow).id),
  legend: () => [],
});

export const INSURGENCY_LAYER = defineLayer<InsurgencySystem>({
  id: 'insurgency',
  order: 0,
  labelKey: 'travel.starMap.layer.factionWarfare',
  load: NO_LOAD,
  dot: (_s, system) => {
    if (!system) return { fill: null, r: DOT };
    if (isSuppressed(system)) return won(SUPPRESSED_COLOR, SUPPRESSED_COLOR);
    if (isCorrupted(system)) return won(DANGER_COLOR, DANGER_COLOR);
    return nearing(TEXT_DIM, DANGER_COLOR, system.corruptionPercent);
  },
  figure: (_s, system) => (system ? { text: corruptionText(system), color: TEXT_DIM } : null),
  nameIds: (data) => [...data.values.keys()],
  legend: () => [],
});
