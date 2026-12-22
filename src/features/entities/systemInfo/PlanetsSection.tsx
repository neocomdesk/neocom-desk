import { useTranslation } from 'react-i18next';
import { Pill } from '@/components/ui/Pill';
import { Spinner } from '@/components/ui/Spinner';
import type { PlanetType } from '@/esi/endpoints';
import { formatCount } from '@/lib/formatCount';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { planetName } from '@/sde/celestialNames';
import { loadPi, loadPiPlanetRadius, loadPiSystemPlanets, loadPlanetSystems } from '@/sde/loadSde';
import { InfoSection } from './InfoSection';
import { planetRows } from './planetRows';

export function PlanetsSection({ systemId, systemName }: { systemId: number; systemName: string }) {
  const { t } = useTranslation();
  const planets = useAsyncLoad(loadPiSystemPlanets).data?.[systemId];
  const systems = useAsyncLoad(loadPlanetSystems);
  const radius = useAsyncLoad(loadPiPlanetRadius);
  const pi = useAsyncLoad(loadPi);
  const counts = Object.entries(planets ?? {}) as [PlanetType, number][];
  if (counts.length === 0) return null;
  const triples = systems.data?.[systemId];
  const loading = [systems, radius, pi].some((load) => load.status === 'loading');
  const rows =
    triples && radius.data && pi.data ? planetRows(triples, radius.data, pi.data.raw) : [];
  return (
    <InfoSection title={t('placeInfo.planets')}>
      {loading ? (
        <Spinner size="sm" showLabel className="text-sm" />
      ) : rows.length === 0 ? (
        <p className="text-sm">
          {counts
            .map(([type, count]) =>
              t('placeInfo.planetCount', { type: t(`pi.planetType.${type}`), count })
            )
            .join(' · ')}
        </p>
      ) : (
        <ul>
          {rows.map((row) => (
            <li
              key={row.planetId}
              className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line py-1.5 text-xs last:border-b-0"
            >
              <span className="w-28 font-semibold text-text">
                {planetName(systemName, row.index)}
              </span>
              <span className="w-28">
                <Pill>{t(`pi.planetType.${row.type}`)}</Pill>
              </span>
              <span className="w-24 text-right tabular-nums">
                {row.diameterKm != null &&
                  t('placeInfo.planetDiameter', { value: formatCount(row.diameterKm) })}
              </span>
              <span className="min-w-0 flex-1 text-text-dim max-md:basis-full">
                {row.resources.join(', ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </InfoSection>
  );
}
