import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Spinner } from '@/components/ui';
import { Eyebrow } from '@/components/ui/Eyebrow';
import { topShips, type KillRecord } from '@/engine/pilotList/killActivity';
import { useTypeNames } from '@/features/character/useTypeNames';
import { formatDateOnly } from '@/lib/timestamp';
import type { PilotTopShip } from '@/lib/zkillboard';
import { HullColumn, LikelyFitNote, ShipUseCounts, type Hull } from './HullColumn';
import { HULLS_SHOWN, type PilotIndexState } from './usePilotIndex';

export function PilotShips({
  kills,
  flown,
  index = null,
}: {
  kills: readonly KillRecord[] | null;
  flown: readonly PilotTopShip[] | null;
  index?: PilotIndexState;
}) {
  const { t } = useTranslation();
  const recent = index !== null && index !== 'loading' && index.ships.length > 0 ? index : null;
  const flew = useMemo<Hull[]>(
    () =>
      recent !== null
        ? recent.ships.map((ship) => ({
            shipTypeId: ship.shipTypeId,
            count: <ShipUseCounts ship={ship} />,
            note: ship.fit && <LikelyFitNote fit={ship.fit} />,
          }))
        : (flown ?? [])
            .slice(0, HULLS_SHOWN)
            .map((ship) => ({ shipTypeId: ship.shipTypeId, count: ship.kills })),
    [flown, recent]
  );
  const killed = useMemo<Hull[]>(
    () =>
      kills === null
        ? []
        : topShips(
            kills.map((kill) => kill.victimShipTypeId),
            HULLS_SHOWN
          ),
    [kills]
  );

  const names = useTypeNames([...flew, ...killed].map((hull) => hull.shipTypeId));

  if (index !== 'loading' && flew.length === 0 && killed.length === 0) return null;
  const day = (date: string) => formatDateOnly(new Date(`${date}T00:00:00Z`), 'UTC');
  const name = (id: number) => names.get(id) ?? t('common.unknownType', { id });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {index === 'loading' && flew.length === 0 ? (
        <section className="min-w-0 space-y-1.5" aria-label={t('travel.pilot.ships.used')}>
          <Eyebrow as="h3">{t('travel.pilot.ships.used')}</Eyebrow>
          <Spinner
            size="sm"
            showLabel
            label={t('travel.pilot.ships.loading')}
            className="text-xs"
          />
        </section>
      ) : (
        flew.length > 0 && (
          <HullColumn
            title={t(recent ? 'travel.pilot.ships.used' : 'travel.pilot.ships.flies')}
            hulls={flew}
            name={name}
            basis={
              recent
                ? [
                    t('travel.pilot.ships.usedBasis', {
                      from: day(recent.from),
                      through: day(recent.through),
                    }),
                    recent.missingDays > 0 &&
                      t('travel.pilot.ships.usedMissing', { count: recent.missingDays }),
                  ]
                    .filter(Boolean)
                    .join(' ')
                : t('travel.pilot.ships.fliesBasis')
            }
          />
        )
      )}
      {killed.length > 0 && kills !== null && (
        <HullColumn
          title={t('travel.pilot.ships.killed')}
          hulls={killed}
          name={name}
          basis={t('travel.pilot.activity.basis', { count: kills.length })}
        />
      )}
    </div>
  );
}
