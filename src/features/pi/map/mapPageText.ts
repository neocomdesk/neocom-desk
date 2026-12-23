import type { TFunction } from 'i18next';
import type { PlanetType } from '@/engine/pi/goalTypes';
import { formatCount } from '@/lib/formatCount';
import { formatIskCompact } from '@/lib/isk';
import { formatList } from '@/lib/listFormat';
import { planetName } from './mapText';
import type { MapFigure, WhereMade } from './mapPageView';
import type { MapTier } from './mapModel';

export interface MapNames {
  type: (typeId: number) => string;
  planet: (planetId: number) => string;
}

export const typeList = (t: TFunction, types: readonly PlanetType[]): string =>
  formatList(
    types.map((type) => planetName(t, type)),
    'disjunction'
  );

export const planetList = (names: MapNames, planetIds: readonly number[]): string =>
  formatList(planetIds.map(names.planet));

export function columnLabel(t: TFunction, tier: MapTier): string {
  if (tier === 0) return '';
  return t(tier > 2 ? 'piMap.page.colEstimate' : 'piMap.page.colOnePlanet');
}

export function figureValue(figure: MapFigure): string | null {
  return figure.kind === 'one-planet' || figure.kind === 'estimate'
    ? formatIskCompact(figure.iskPerDay)
    : null;
}

export function listFigure(t: TFunction, figure: MapFigure): string {
  switch (figure.kind) {
    case 'one-planet':
    case 'estimate':
      return formatIskCompact(figure.iskPerDay);
    case 'several-planets':
      return t('piMap.page.severalPlanets');
    case 'pending':
      return t('piMap.page.pending');
    case 'unpriced':
      return t('piMap.page.unpriced');
    case 'no-fit':
      return t('piMap.page.noFit');
    case 'raw':
      return '';
  }
}

export function whereSentence(
  t: TFunction,
  where: WhereMade,
  names: MapNames,
  product: { tier: MapTier; hosts: readonly PlanetType[] }
): string {
  if (where.kind === 'made') {
    const planets = planetList(names, where.planetIds);
    if (where.imports.length === 0) return t('piMap.page.made', { planets });
    return t('piMap.page.madeImports', {
      planets,
      inputs: formatList(
        where.imports.map((input) =>
          t('piMap.page.importFrom', {
            name: names.type(input.typeId),
            planet: planetList(names, input.planetIds),
          })
        )
      ),
    });
  }
  if (product.tier === 0) {
    return t('piMap.page.rawTypes', { types: typeList(t, product.hosts) });
  }
  switch (where.kind) {
    case 'one-planet-types':
      return t('piMap.page.oneType', { types: typeList(t, where.types) });
    case 'several-planets':
      return t('piMap.page.several');
    case 'several-missing':
      return t('piMap.page.missing', { count: where.missingRawIds.length });
    case 'no-factory-host':
      return t('piMap.page.noHost', { types: typeList(t, where.types) });
    case 'several-covered':
      return t('piMap.page.covered');
    case 'combine-or-one':
      return t('piMap.page.combine', { types: typeList(t, where.types) });
    case 'could-use':
      return where.any
        ? t('piMap.page.couldUseAny')
        : t('piMap.page.couldUse', {
            planets: formatList(where.planetIds.map(names.planet), 'disjunction'),
          });
    case 'none-yet':
      return t('piMap.page.noneYet', { types: typeList(t, where.types) });
  }
}

export const units = (value: number): string => formatCount(Math.round(value));
