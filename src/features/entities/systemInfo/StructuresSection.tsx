import { useTranslation } from 'react-i18next';
import { listCachedStructurePlaces } from '@/features/character/structures';
import { TypeIcon } from '@/components/ui';
import { useAsyncLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadTypes } from '@/sde/loadSde';
import { PlaceLink } from '../EntityLink';
import { InfoSection } from './InfoSection';
import { withoutSystemName } from './withoutSystemName';

export function StructuresSection({
  systemId,
  systemName,
}: {
  systemId: number;
  systemName: string;
}) {
  const { t } = useTranslation();
  const load = useKeyedLoad(String(systemId), () =>
    listCachedStructurePlaces().then((places) =>
      places
        .filter((place) => place.systemId === systemId)
        .sort((a, b) => a.name.localeCompare(b.name))
    )
  );
  const types = useAsyncLoad(loadTypes).data;
  const structures = load.data ?? [];
  if (structures.length === 0) return null;
  return (
    <InfoSection title={t('placeInfo.system.structures')} meta={structures.length}>
      <ul className="grid gap-x-8 gap-y-2 md:grid-cols-2">
        {structures.map((structure) => (
          <li key={structure.id} className="flex items-center gap-2.5">
            <TypeIcon
              typeId={structure.typeId}
              size={64}
              width={32}
              height={32}
              className="rounded-xs"
            />
            <div className="min-w-0">
              <p className="text-sm">
                <PlaceLink id={structure.id}>
                  {withoutSystemName(structure.name, systemName)}
                </PlaceLink>
              </p>
              <p className="text-xs text-text-dim">{types?.[String(structure.typeId)]?.name}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-text-dim">{t('placeInfo.system.structuresNote')}</p>
    </InfoSection>
  );
}
