import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DataAgeBadge,
  FilterChip,
  LoadFailedState,
  Panel,
  SegmentedControl,
  Spinner,
} from '@/components/ui';
import { securityBand } from '@/engine/securityStatus';
import { jumpsFromCurrent } from '@/features/route/jumpsFromCurrent';
import { isStillGoing } from '@/engine/losses/battle';
import { DAY_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import {
  useKeptLoad,
  useKeptWhileRereading,
  useKeyedLoad,
  useWindowedLoad,
} from '@/lib/useAsyncLoad';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { loadSolarSystemsById } from '@/sde/solarSystems';
import type { Fight } from '../../../../functions/src/fights';
import { loadFightList } from './fightData';
import { FightRows } from './FightRows';
import { useTopRows } from './useBattleRows';

const NEAR_JUMPS = 10;
const NOW_LISTED = 8;
const BIGGEST_LISTED = 8;
const FILTERS = ['all', 'near', 'highsec', 'lowsec', 'nullsec'] as const;

type Filter = (typeof FILTERS)[number];
type Span = 'day' | 'week';

export function FightFeed() {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const characterId = useActiveCharacter((state) => state.activeCharacterId);
  const [chosen, setFilter] = useState<Filter>('all');
  const [span, setSpan] = useState<Span>('day');
  const list = useKeptWhileRereading(
    useWindowedLoad('fights', loadFightList, 5 * MINUTE_MS),
    'fights'
  );
  const fights = list.data?.fights;

  const loadContext = useCallback(async () => {
    const byId = await loadSolarSystemsById();
    const ids = [...new Set((fights ?? []).map(({ systemId }) => systemId))];
    const jumps =
      characterId === null ? new Map<number, number>() : await jumpsFromCurrent(characterId, ids);
    return { byId, jumps };
  }, [fights, characterId]);
  const context = useKeptLoad(
    useKeyedLoad(fights ? `${list.data?.completeAt}:${characterId}` : null, loadContext)
  ).data;

  const jumps = context?.jumps;
  const filter = chosen === 'near' && !jumps?.size ? 'all' : chosen;
  const matching = useMemo(() => {
    const matches = (fight: Fight) => {
      if (filter === 'all') return true;
      if (filter === 'near') return (jumps?.get(fight.systemId) ?? Infinity) <= NEAR_JUMPS;
      const system = context?.byId?.get(fight.systemId);
      return system !== undefined && securityBand(system.security) === filter;
    };
    return (fights ?? []).filter(matches);
  }, [fights, filter, jumps, context]);
  const current = matching.filter((fight) => isStillGoing(fight.to, now));
  const biggest = matching
    .filter((fight) => now - fight.to < (span === 'day' ? DAY_MS : 7 * DAY_MS))
    .sort((a, b) => b.isk - a.isk)
    .slice(0, BIGGEST_LISTED);
  const top = useTopRows(current, NOW_LISTED);

  if (list.status === 'failed')
    return <LoadFailedState title={t('travel.battle.discover.failed')} onRetry={list.retry} />;
  if (list.status !== 'ready')
    return <Spinner block="panel" showLabel label={t('travel.battle.discover.loading')} />;
  if (list.data === null) return null;

  const chips = FILTERS.filter((id) => id !== 'near' || (jumps?.size ?? 0) > 0);
  const empty = (
    <p className="px-3 py-2 text-sm text-text-dim">{t('travel.battle.discover.none')}</p>
  );
  return (
    <>
      <div
        role="group"
        aria-label={t('travel.battle.discover.filter')}
        className="flex flex-wrap gap-1.5"
      >
        {chips.map((id) => (
          <FilterChip
            key={id}
            label={t(`travel.battle.discover.filters.${id}`)}
            selected={filter === id}
            onToggle={() => setFilter(id)}
          />
        ))}
      </div>
      <Panel
        title={t('travel.battle.discover.now')}
        meta={<DataAgeBadge date={new Date(list.data.completeAt)} alwaysVisible />}
        padded={false}
      >
        {current.length === 0 ? (
          empty
        ) : (
          <FightRows fights={top.shown} now={now} jumps={jumps} markOngoing={false} />
        )}
        {top.toggle && <div className="border-t border-line px-2 pt-1 pb-2">{top.toggle}</div>}
      </Panel>
      <Panel
        title={t('travel.battle.discover.biggest')}
        padded={false}
        actions={
          <SegmentedControl<Span>
            label={t('travel.battle.discover.span')}
            size="sm"
            value={span}
            onChange={setSpan}
            options={[
              { value: 'day', label: t('travel.battle.discover.day') },
              { value: 'week', label: t('travel.battle.discover.week') },
            ]}
          />
        }
      >
        {biggest.length === 0 ? empty : <FightRows fights={biggest} now={now} jumps={jumps} />}
      </Panel>
    </>
  );
}
