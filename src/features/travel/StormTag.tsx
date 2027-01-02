import { useTranslation } from 'react-i18next';
import { HintText } from '@/components/ui/HintText';
import type { SystemStorm } from '@/engine/starMap/metaliminalStorms';
import { formatAge } from '@/lib/age';
import { useNow } from '@/lib/useNow';
import { stormsText } from './stormData';

export function StormTag({ storms }: { storms: readonly SystemStorm[] }) {
  const { t } = useTranslation();
  const now = useNow();
  return (
    <HintText
      content={storms.map(({ storm }) => (
        <span key={storm.id} className="block">
          {storm.systemName !== null && storm.reportedAt !== null
            ? t('travel.storms.reported', {
                storm: storm.name,
                system: storm.systemName,
                age: formatAge(now - storm.reportedAt, t),
              })
            : t('travel.storms.reportedUnplaced', { storm: storm.name })}
        </span>
      ))}
      className="text-[0.6875rem] text-warning"
    >
      {stormsText(storms, t)}
    </HintText>
  );
}
