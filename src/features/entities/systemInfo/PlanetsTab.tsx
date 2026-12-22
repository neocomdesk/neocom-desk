import { useTranslation } from 'react-i18next';
import { Button, Spinner, TypeIcon } from '@/components/ui';
import { Well } from '@/components/ui/Well';
import type { PlanetType } from '@/esi/endpoints';
import { PlanetImage } from '@/features/pi/PlanetImage';
import { PLANET_TYPE_ID } from '@/features/pi/planetTypeIcons';
import { cx } from '@/lib/cx';
import { formatCount } from '@/lib/formatCount';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { planetName, romanNumeral } from '@/sde/celestialNames';
import { loadPi, loadPiPlanetRadius, loadPiSystemPlanets, loadPlanetSystems } from '@/sde/loadSde';
import {
  drawnPlanetSizes,
  LARGEST_PLANET_PX,
  planetGroups,
  planetRows,
  type PlanetGroup,
  type PlanetRow,
} from './planetRows';

const ONE_ROW_PLANETS = 12;

function PlanetStrip({
  rows,
  systemName,
  crowded,
}: {
  rows: readonly PlanetRow[];
  systemName: string;
  crowded: boolean;
}) {
  const { t } = useTranslation();
  const sizes = drawnPlanetSizes(rows);
  return (
    <ol
      className={cx(
        'relative flex rounded-xs border border-line bg-bg px-1 py-2 md:px-3',
        crowded && 'max-md:grid max-md:grid-cols-9 max-md:gap-y-2'
      )}
    >
      <i
        aria-hidden="true"
        className={cx('absolute inset-x-0 top-9.5 h-px bg-line-bright', crowded && 'max-md:hidden')}
      />
      {rows.map((row) => {
        const size = sizes.get(row.planetId)!;
        return (
          <li
            key={row.planetId}
            className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-xs"
          >
            <span className="flex h-15 w-full items-center justify-center">
              <span
                className="aspect-square"
                style={{ width: `min(${size}px, ${(size / LARGEST_PLANET_PX) * 100}%)` }}
              >
                <TypeIcon
                  typeId={PLANET_TYPE_ID[row.type]}
                  size={64}
                  className="size-full rounded-full"
                />
              </span>
            </span>
            <span aria-hidden="true" className="font-semibold text-text">
              {romanNumeral(row.index)}
            </span>
            <span className="sr-only">
              {planetName(systemName, row.index)} {t(`pi.planetType.${row.type}`)}
            </span>
            {!crowded && row.diameterKm !== null && (
              <span className="hidden text-[0.6875rem] tabular-nums text-text-dim md:block">
                {t('placeInfo.planetDiameter', { value: formatCount(row.diameterKm) })}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function PlanetTypeCard({
  group,
  diametersInStrip,
}: {
  group: PlanetGroup;
  diametersInStrip: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Well as="li" size="lg">
      <div className="flex items-center gap-3">
        <PlanetImage type={group.type} size={48} />
        <div>
          <p className="font-semibold text-text">
            {t(`pi.planetType.${group.type}`)}{' '}
            <span className="font-normal text-text-dim">{`× ${group.planets.length}`}</span>
          </p>
          <p className="flex flex-wrap gap-x-3 text-xs text-text-dim">
            {group.planets.map((planet) => (
              <span key={planet.planetId} className="whitespace-nowrap tabular-nums">
                <span className="font-semibold text-text">{romanNumeral(planet.index)}</span>
                {planet.diameterKm !== null && (
                  <span className={cx('ml-1', diametersInStrip && 'md:hidden')}>
                    {t('placeInfo.planetDiameter', { value: formatCount(planet.diameterKm) })}
                  </span>
                )}
              </span>
            ))}
          </p>
        </div>
      </div>
      <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-line pt-2.5 text-xs text-text">
        {group.resources.map((resource) => (
          <li key={resource.typeID} className="flex items-center gap-2">
            <TypeIcon typeId={resource.typeID} size={32} width={24} height={24} />
            {resource.name}
          </li>
        ))}
      </ul>
    </Well>
  );
}

export function PlanetsTab({ systemId, systemName }: { systemId: number; systemName: string }) {
  const { t } = useTranslation();
  const planets = useAsyncLoad(loadPiSystemPlanets);
  const systems = useAsyncLoad(loadPlanetSystems);
  const radius = useAsyncLoad(loadPiPlanetRadius);
  const pi = useAsyncLoad(loadPi);
  const loads = [planets, systems, radius, pi];
  if (loads.some((load) => load.status === 'loading'))
    return <Spinner size="sm" showLabel className="pt-3 text-sm" />;
  const triples = systems.data?.[systemId];
  const rows = triples && pi.data ? planetRows(triples, radius.data ?? {}, pi.data) : [];
  if (rows.length === 0) {
    const counts = Object.entries(planets.data?.[systemId] ?? {}) as [PlanetType, number][];
    const failed = loads.filter((load) => load.status === 'failed');
    return (
      <div className="space-y-2 pt-3 text-sm">
        {counts.length > 0 && (
          <p>
            {counts
              .map(([type, count]) =>
                t('placeInfo.planetCount', { type: t(`pi.planetType.${type}`), count })
              )
              .join(' · ')}
          </p>
        )}
        {failed.length > 0 ? (
          <p role="alert" className="flex flex-wrap items-center gap-2 text-text-dim">
            {t('placeInfo.system.planetsFailed')}
            <Button size="sm" onClick={() => failed.forEach((load) => load.retry())}>
              {t('common.retry')}
            </Button>
          </p>
        ) : (
          counts.length === 0 && <p>{t('placeInfo.system.noPlanets')}</p>
        )}
      </div>
    );
  }
  const crowded = rows.length > ONE_ROW_PLANETS;
  return (
    <div className="space-y-3 pt-3">
      <PlanetStrip rows={rows} systemName={systemName} crowded={crowded} />
      <ul className="grid gap-3 md:grid-cols-2">
        {planetGroups(rows).map((group) => (
          <PlanetTypeCard key={group.type} group={group} diametersInStrip={!crowded} />
        ))}
      </ul>
    </div>
  );
}
