import { useTranslation } from 'react-i18next';
import { suggestionOptionClassName } from '@/components/ui/controlStyles';
import { SolarSystemPicker } from '@/features/route/SolarSystemPicker';
import type { PlanNames } from './planPage';
import type { FinderOrigin } from '../usePlanetFinder';

export function FinderOriginPicker({ origin, names }: { origin: FinderOrigin; names: PlanNames }) {
  const { t } = useTranslation();
  const { colonySystems, currentSystemId, currentSystemName, pick } = origin;
  const label = t('piPlan.page.add.searchFrom');
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="shrink-0 text-text-dim">{label}</span>
      <SolarSystemPicker
        field
        className="min-w-0 flex-1"
        value={origin.systemId}
        onChange={pick}
        ariaLabel={label}
        placeholder={t('jumpRange.searchPlaceholder')}
        footer={(close) => {
          const option = (key: string, name: string, note: string, choose: () => void) => (
            <li key={key}>
              <button
                type="button"
                className={`${suggestionOptionClassName(false)} w-full justify-between gap-2 text-left`}
                onClick={() => {
                  choose();
                  close();
                }}
              >
                <span className="min-w-0 truncate">{name}</span>{' '}
                <span className="shrink-0 text-xs text-text-dim">{note}</span>
              </button>
            </li>
          );
          return (
            <ul className="border-t border-line pt-2">
              {currentSystemId !== null &&
                option(
                  'current',
                  currentSystemName ?? names.system(currentSystemId),
                  t('jumpRange.currentSystemLabel'),
                  () => pick('current')
                )}
              {colonySystems.map(({ systemId, planets }) =>
                option(
                  String(systemId),
                  names.system(systemId),
                  t('piPlan.page.add.yourPlanets', { count: planets }),
                  () => pick(systemId)
                )
              )}
            </ul>
          );
        }}
      />
    </div>
  );
}
