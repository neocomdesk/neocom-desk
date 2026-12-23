import type { ModuleWeaponFigures } from '@/engine/fittings/types';
import { formatDistanceKm } from '@/engine/pilotList/formatDistanceKm';
import type { Translate } from '@/lib/translate';
import { fixed1, fixedFormat } from '@/lib/fixedFormat';

const fixed2 = fixedFormat(2);

export function weaponLines(t: Translate, weapon: ModuleWeaponFigures | undefined): string[] {
  if (!weapon) return [];
  return [
    weapon.optimal > 0
      ? t('fittings.ring.card.optimal', { value: formatDistanceKm(weapon.optimal / 1000) })
      : null,
    weapon.falloff > 0
      ? t('fittings.ring.card.falloff', { value: formatDistanceKm(weapon.falloff / 1000) })
      : null,
    weapon.dps > 0 ? t('fittings.ring.card.dps', { value: fixed1(weapon.dps) }) : null,
    weapon.tracking > 0
      ? t('fittings.ring.card.tracking', { value: fixed2(weapon.tracking) })
      : null,
  ].filter((line): line is string => line !== null);
}
