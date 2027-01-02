import { useTranslation } from 'react-i18next';
import { HintText } from '@/components/ui/HintText';
import type { SystemStorm } from '@/engine/starMap/metaliminalStorms';
import { formatAge } from '@/lib/age';
import { useNow } from '@/lib/useNow';
import { stormsText, stormType } from './stormData';

export function StormTag({ storms }: { storms: readonly SystemStorm[] | undefined }) {
  const { t } = useTranslation();
  const now = useNow();
  if (!storms) return null;
  return (
    <HintText
      content={storms.map(({ storm }) => (
        <span key={storm.id} className="block">
          {storm.reportedAt !== null
            ? t('travel.storms.reported', {
                storm: stormType(storm, t),
                system: storm.systemName ?? `#${storm.systemId}`,
                age: formatAge(now - storm.reportedAt, t),
              })
            : t('travel.storms.reportedUnplaced', { storm: stormType(storm, t) })}
        </span>
      ))}
      className="text-[0.6875rem] text-warning"
    >
      {stormsText(storms, t)}
    </HintText>
  );
}
