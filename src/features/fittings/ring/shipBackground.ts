import { empireFactionOf } from '@/engine/empireFactions';
import { readLocal, writeLocal } from '@/lib/safeLocalStorage';
import { HOLOGRAM_URLS } from './skinsUrl';

export const SKY_BACKGROUNDS = ['amarr', 'caldari', 'gallente', 'minmatar', 'jove'] as const;

export type ShipBackground = 'default' | 'transparent' | (typeof SKY_BACKGROUNDS)[number];

export const SHIP_BACKGROUNDS: readonly ShipBackground[] = [
  'default',
  'transparent',
  ...SKY_BACKGROUNDS,
];

const PIRATE_SKIES: Readonly<Record<number, ShipBackground>> = {
  500010: 'caldari',
  500011: 'minmatar',
  500012: 'amarr',
  500019: 'amarr',
  500020: 'gallente',
};

export function factionBackground(factionId: number | undefined): ShipBackground {
  return empireFactionOf(factionId) ?? PIRATE_SKIES[factionId ?? 0] ?? 'default';
}

export function backgroundPreviewUrl(background: ShipBackground): string | null {
  if (background === 'transparent') return null;
  const sky = background === 'default' ? 'nebula' : `sky-${background}`;
  return `${HOLOGRAM_URLS.backdropUrl}${sky}-0.webp`;
}

const backgroundKey = (typeId: number) => `shipBackground.${typeId}`;

export function readBackground(typeId: number): ShipBackground | null {
  const saved = readLocal(backgroundKey(typeId));
  return SHIP_BACKGROUNDS.find((background) => background === saved) ?? null;
}

export function saveBackground(typeId: number, background: ShipBackground): void {
  writeLocal(backgroundKey(typeId), background);
}
