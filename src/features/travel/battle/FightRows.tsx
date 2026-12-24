import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { IskAmount, RowCaret, TypeIcon } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { Pill } from '@/components/ui/Pill';
import { SecurityStatus } from '@/components/SecurityStatus';
import type { PilotFight } from '@/engine/losses/pilotFights';
import { resolveNames } from '@/features/character/names';
import { OrgLogo } from '@/features/entities';
import { loadRegionName } from '@/features/places';
import { MINUTE_MS } from '@/lib/age';
import { cx } from '@/lib/cx';
import { NO_NAMES } from '@/lib/emptyCollections';
import { eveCalendarTime } from '@/lib/eveTime';
import { idSetKey } from '@/lib/idSetKey';
import { formatNumber } from '@/lib/numberLocale';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import type { Fight } from '../../../../functions/src/fights';
import { battlePath } from './battlePath';

const ONGOING_MS = 30 * MINUTE_MS;
const SHIPS_SHOWN = 4;

function isOngoing(to: number, now: number): boolean {
  return now - to < ONGOING_MS;
}

function useFightPlaces(systemIds: readonly number[]) {
  const key = idSetKey([...systemIds]);
  const load = useCallback(async () => {
    const byId = await loadSolarSystemsById();
    const systems = key.split(',').flatMap((id) => byId?.get(Number(id)) ?? []);
    const regionIds = [...new Set(systems.map(({ regionId }) => regionId))];
    const regions = new Map(
      await Promise.all(regionIds.map(async (id) => [id, await loadRegionName(id)] as const))
    );
    return new Map(
      systems.map((system) => [
        system.id,
        { ...system, region: regions.get(system.regionId) ?? null },
      ])
    );
  }, [key]);
  return useKeptLoad(useKeyedLoad(key === '' ? null : key, load)).data;
}

function useOrgNames(ids: readonly number[]): ReadonlyMap<number, string> {
  const key = idSetKey([...ids]);
  const load = useCallback(() => resolveNames(key.split(',').map(Number)), [key]);
  return useKeptLoad(useKeyedLoad(key === '' ? null : key, load)).data ?? NO_NAMES;
}

const isListed = (fight: Fight | PilotFight): fight is Fight => 'groups' in fight;

export function FightRows({
  fights,
  now,
  jumps,
}: {
  fights: readonly (Fight | PilotFight)[];
  now: number;
  jumps?: ReadonlyMap<number, number>;
}) {
  const { t } = useTranslation();
  const places = useFightPlaces(fights.map(({ systemId }) => systemId));
  const names = useOrgNames(
    useMemo(
      () =>
        fights.flatMap((fight) =>
          isListed(fight) ? fight.groups.slice(0, 2).map(([id]) => id) : []
        ),
      [fights]
    )
  );
  if (places === undefined) return null;
  return (
    <ul className="divide-y divide-line text-sm">
      {fights.map((fight) => {
        const place = places.get(fight.systemId);
        if (!place) return null;
        const listed = isListed(fight);
        const away = jumps?.get(fight.systemId);
        return (
          <li key={`${fight.systemId}:${fight.at}`}>
            <Link
              to={battlePath(place.name, fight.at)}
              className={cx(
                'group flex items-center gap-3 px-3 py-1.5',
                rowInteractiveClassName,
                focusRingInsetClassName
              )}
            >
              <span className="grid min-w-0 flex-1 gap-x-4 gap-y-1 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-center">
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-semibold">{place.name}</span>
                    <SecurityStatus security={place.security} />
                    {isOngoing(listed ? fight.to : fight.at, now) && (
                      <Pill tone="warning">{t('travel.battle.stillGoing')}</Pill>
                    )}
                  </span>
                  <span className="block text-xs text-text-dim md:truncate">
                    {[
                      place.region,
                      eveCalendarTime(listed ? fight.from : fight.at),
                      away !== undefined &&
                        t('travel.battle.discover.jumps', {
                          count: away,
                          shown: formatNumber(away),
                        }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </span>
                {listed ? (
                  <span className="flex min-w-0 gap-x-3 gap-y-1 max-md:flex-col md:items-center">
                    {fight.groups.slice(0, 2).map(([id, isAlliance]) => (
                      <span key={id} className="flex min-w-0 items-center gap-1.5">
                        <OrgLogo kind={isAlliance ? 'alliance' : 'corporation'} id={id} size="sm" />
                        <span className="truncate text-text-dim max-md:text-xs">
                          {names.get(id) ?? t('travel.pilot.list.org.unnamed', { id })}
                        </span>
                      </span>
                    ))}
                  </span>
                ) : (
                  <span className="flex min-w-0 items-center gap-1">
                    {fight.lostShips.slice(0, SHIPS_SHOWN).map((shipTypeId, index) => (
                      <TypeIcon
                        key={index}
                        typeId={shipTypeId}
                        size={64}
                        className="size-6 shrink-0 rounded-xs border border-line bg-panel-2"
                      />
                    ))}
                  </span>
                )}
              </span>
              <span className="w-24 shrink-0 text-right tabular-nums">
                {listed ? (
                  <>
                    <span className="block font-semibold">
                      <IskAmount value={fight.isk} />
                    </span>
                    <span className="block text-xs text-text-dim">
                      {t('travel.battle.pilots', {
                        count: fight.pilots,
                        shown: formatNumber(fight.pilots),
                      })}
                    </span>
                  </>
                ) : (
                  <>
                    {fight.kills > 0 && (
                      <span className="block text-success">
                        {t('travel.battle.kills', {
                          count: fight.kills,
                          shown: formatNumber(fight.kills),
                        })}
                      </span>
                    )}
                    {fight.losses > 0 && (
                      <span className="block text-danger">
                        {t('travel.battle.discover.lossCount', {
                          count: fight.losses,
                          shown: formatNumber(fight.losses),
                        })}
                      </span>
                    )}
                  </>
                )}
              </span>
              <RowCaret />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
