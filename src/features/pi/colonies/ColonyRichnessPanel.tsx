import { useTranslation } from 'react-i18next';
import { SlideOver } from '@/components/ui';
import type { CharacterPlanet } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { ColonyRichness } from '../map/ColonyRichness';

export function ColonyRichnessPanel({
  planet,
  name,
  pi,
  onClose,
}: {
  planet: CharacterPlanet;
  name: string;
  pi: PiData;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const type = planet.planet_type;
  return (
    <SlideOver
      open
      onClose={onClose}
      title={t('piColonies.page.richTitle', { name })}
      contentKey={planet.planet_id}
    >
      <ColonyRichness
        planetId={planet.planet_id}
        type={type}
        resources={pi.raw
          .filter((raw) => raw.planetTypes.includes(type))
          .map((raw) => ({ typeId: raw.typeID, name: raw.name }))}
      />
    </SlideOver>
  );
}
