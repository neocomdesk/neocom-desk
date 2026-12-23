import type { PlanetType } from '@/engine/pi/goalTypes';
import { formatCount } from '@/lib/formatCount';
import { formatList } from '@/lib/listFormat';
import type { Translate } from '@/lib/translate';

export interface PiNames {
  type: (typeId: number) => string;
  planet: (planetId: number) => string;
}

export const units = (value: number): string => formatCount(Math.round(value));

export const planetList = (names: PiNames, planetIds: readonly number[]): string =>
  formatList(planetIds.map(names.planet));

export const typeList = (names: PiNames, typeIds: readonly number[]): string =>
  formatList(typeIds.map(names.type));

export const planetTypeName = (t: Translate, type: PlanetType): string =>
  t(`pi.planetType.${type}`);

export const eitherType = (t: Translate, types: readonly PlanetType[]): string =>
  formatList(
    types.map((type) => planetTypeName(t, type)),
    'disjunction'
  );
