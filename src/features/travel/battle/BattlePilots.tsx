import { useCallback, useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { CharacterAvatar, IskAmount, Spinner } from '@/components/ui';
import { entityLinkClassName } from '@/components/ui/entityLinkClassName';
import { RowTappableContext } from '@/components/ui/tooltipHold';
import { battlePilots, type BattleGroup, type BattlePilot } from '@/engine/losses/battle';
import type { RecentKill } from '@/engine/route/recentKills';
import { resolveNames } from '@/features/character/names';
import { CharacterLink } from '@/features/entities';
import { entityInfoNavigation } from '@/lib/entityInfo';
import { idSetKey } from '@/lib/idSetKey';
import { formatNumber } from '@/lib/numberLocale';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { ShipCell } from '../ShipCell';
import type { TypeLabel } from '../useTypeLabel';
import type { NameOf } from './battleParts';
import { useTopRows } from './useBattleRows';

const TOP_PILOTS = 10;

export function BattlePilots({
  kills,
  group,
  nameOf,
  typeLabel,
}: {
  kills: readonly RecentKill[];
  group: BattleGroup;
  nameOf: NameOf;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const pilots = useMemo(() => battlePilots(kills, group.id), [kills, group.id]);
  const idKey = idSetKey(pilots.map(({ characterId }) => characterId));
  const loadNames = useCallback(() => resolveNames(idKey.split(',').map(Number)), [idKey]);
  const names = useKeptLoad(useKeyedLoad(idKey, loadNames));
  const { shown, toggle } = useTopRows(pilots, TOP_PILOTS);
  if (names.status === 'loading')
    return <Spinner block="panel" label={t('travel.battle.loadingPilots')} />;
  return (
    <div className="-mx-2 border-t border-line bg-panel-2 px-2 pb-1">
      <RowTappableContext.Provider value>
        <ul className="divide-y divide-line">
          {shown.map((pilot) => (
            <PilotRow
              key={pilot.characterId}
              pilot={pilot}
              name={names.data?.get(pilot.characterId) ?? nameOf(pilot.characterId)}
              typeLabel={typeLabel}
            />
          ))}
        </ul>
      </RowTappableContext.Provider>
      {toggle}
    </div>
  );
}

function PilotRow({
  pilot: { characterId, kills, finalBlows, ships },
  name,
  typeLabel,
}: {
  pilot: BattlePilot;
  name: string;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const tally = [
    kills > 0 && t('travel.battle.kills', { count: kills, shown: formatNumber(kills) }),
    finalBlows > 0 &&
      t('travel.battle.finalBlows', { count: finalBlows, shown: formatNumber(finalBlows) }),
  ].filter(Boolean);
  return (
    <li className="flex items-start gap-2 py-2">
      <CharacterAvatar characterId={characterId} size="md" loading="lazy" />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2">
          <span className="min-w-0 truncate">
            <CharacterLink id={characterId}>{name}</CharacterLink>
          </span>
          <span className="ml-auto text-xs text-text-dim tabular-nums">{tally.join(' · ')}</span>
        </div>
        {ships.map(({ shipTypeId, loss }) => (
          <div
            key={loss?.killmailId ?? `flown-${shipTypeId}`}
            className="flex min-h-6 items-center justify-between gap-2 text-xs"
          >
            <span className="min-w-0">
              <ShipCell typeId={shipTypeId} name={typeLabel(shipTypeId)} />
            </span>
            {loss && (
              <Link
                {...entityInfoNavigation(location, {
                  kind: 'killmail',
                  id: loss.killmailId,
                  hash: loss.hash,
                })}
                className={entityLinkClassName(
                  'inline-flex min-h-6 shrink-0 items-center tabular-nums'
                )}
              >
                <span className="sr-only">{typeLabel(shipTypeId)}</span>
                <span className="text-isk-neg">
                  {loss.value == null ? (
                    t('travel.battle.lostShip')
                  ) : (
                    <Trans
                      i18nKey="travel.battle.lostIsk"
                      components={{ isk: <IskAmount value={loss.value} /> }}
                    />
                  )}
                </span>
              </Link>
            )}
          </div>
        ))}
      </div>
    </li>
  );
}
