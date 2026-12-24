import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState, Panel, Spinner } from '@/components/ui';
import { useCharacters } from '@/features/character/useCharacters';
import { MINUTE_MS } from '@/lib/age';
import { idSetKey } from '@/lib/idSetKey';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { loadOwnFights } from './fightData';
import { FightRows } from './FightRows';
import { useTopRows } from './useBattleRows';

const LISTED = 5;

export function OwnFights() {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const key = idSetKey(useCharacters().map(({ characterId }) => characterId));
  const load = useCallback(() => loadOwnFights(key.split(',').map(Number)), [key]);
  const read = useKeyedLoad(key === '' ? null : key, load);
  const own = read.data;
  const fights = own?.fights ?? [];
  const { shown, toggle } = useTopRows(fights, LISTED);
  if (read.status === 'failed')
    return <LoadFailedState title={t('travel.battle.discover.failed')} onRetry={read.retry} />;
  if (read.status === 'loading')
    return (
      <Panel title={t('travel.battle.discover.yours')}>
        <Spinner size="sm" showLabel label={t('travel.battle.discover.loading')} />
      </Panel>
    );
  if (fights.length === 0) return null;
  return (
    <Panel
      title={t('travel.battle.discover.yours')}
      meta={own?.through && t('travel.battle.discover.through', { date: own.through })}
      padded={false}
    >
      <FightRows fights={shown} now={now} />
      {toggle && <div className="border-t border-line px-2 pt-1 pb-2">{toggle}</div>}
    </Panel>
  );
}
