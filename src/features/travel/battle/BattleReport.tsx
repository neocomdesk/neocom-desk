import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  CollapsiblePanel,
  EmptyState,
  LoadFailedState,
  Panel,
  Spinner,
  buttonClassName,
  IskAmount,
  IskFigureGroup,
} from '@/components/ui';
import { formatBattleSides, parseBattleSides } from '@/engine/losses/battleLink';
import { tabPath } from '@/lib/pageTabs';
import type { UrlParamCodec } from '@/lib/urlState';
import { useUrlParam } from '@/lib/useUrlState';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import { useTypeLabel } from '../useTypeLabel';
import { BattleHero, BattlePlaceHeading } from './BattleHero';
import { BattleLosses } from './BattleLosses';
import { BattleSidePanel } from './BattleSidePanel';
import { EditSidesDialog } from './EditSidesDialog';
import { GroupList } from './battleParts';
import { useLossCount } from './useBattleRows';
import { sideColumns } from './sideStyle';
import { useBattle, type BattleSides } from './useBattle';

const SIDES_PARAM: UrlParamCodec<BattleSides | null> = {
  parse: parseBattleSides,
  serialize: (sides) => sides && formatBattleSides(sides),
};

export function BattleReport({ systemName, at }: { systemName: string; at: number }) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useUrlParam('sides', SIDES_PARAM);
  const [othersOpen, setOthersOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const { place, load } = useBattle(systemName, at, chosen);
  const typeLabel = useTypeLabel();
  const lossCount = useLossCount();

  if (load.status !== 'ready' || place === null || typeLabel === null) {
    return (
      <>
        <Panel>
          <BattlePlaceHeading systemName={systemName} place={place} from={at} />
        </Panel>
        {load.status === 'failed' ? (
          <LoadFailedState title={t('travel.battle.failed')} onRetry={load.retry} />
        ) : load.status === 'notFound' || load.status === 'unknownSystem' ? (
          <EmptyState
            title={t(
              load.status === 'notFound'
                ? 'travel.battle.notFoundTitle'
                : 'travel.battle.unknownSystemTitle'
            )}
            hint={
              load.status === 'notFound'
                ? t('travel.battle.notFoundHint', { system: place?.name ?? systemName })
                : t('travel.battle.unknownSystemHint', { system: systemName })
            }
            action={
              <Link to={tabPath(TRAVEL_TABS, 'battles')} className={buttonClassName({})}>
                {t('travel.battle.openAnother')}
              </Link>
            }
          />
        ) : (
          <Panel>
            <Spinner block="panel" showLabel label={t('travel.battle.loading')} />
          </Panel>
        )}
      </>
    );
  }

  const { battle, original, edited, names } = load.report;
  const { sides, others } = battle;
  const nameOf = (id: number) => names.get(id) ?? t('travel.pilot.list.org.unnamed', { id });
  return (
    <IskFigureGroup className="space-y-3 stream:space-y-2">
      <BattleHero
        place={place}
        at={at}
        report={load.report}
        chosen={chosen}
        nameOf={nameOf}
        onEdit={() => setEditing(true)}
        onShowOriginal={() => setChosen(null)}
      />
      <div className={cx('grid gap-3 stream:gap-2', sideColumns(sides.length))}>
        {sides.map((side, index) => (
          <BattleSidePanel
            key={side.groups[0]!.id}
            side={side}
            index={index}
            narrow={sides.length > 2}
            nameOf={nameOf}
            typeLabel={typeLabel}
          />
        ))}
      </div>
      {!edited && (
        <p className="text-xs text-text-dim stream:hidden">{t('travel.battle.howSides')}</p>
      )}
      {others.groups.length > 0 && (
        <div className="stream:hidden">
          <CollapsiblePanel
            title={t('travel.battle.others')}
            expanded={othersOpen}
            onToggle={() => setOthersOpen(!othersOpen)}
            meta={
              <>
                {[
                  t('travel.battle.groups', {
                    count: others.groups.length,
                    shown: formatNumber(others.groups.length),
                  }),
                  lossCount(others),
                ].join(' · ')}
                {others.isk > 0 && (
                  <>
                    {' '}
                    · <IskAmount value={others.isk} />
                  </>
                )}
              </>
            }
          >
            <GroupList groups={others.groups} nameOf={nameOf} withLosses />
          </CollapsiblePanel>
        </div>
      )}
      <BattleLosses battle={battle} nameOf={nameOf} typeLabel={typeLabel} />
      {editing && (
        <EditSidesDialog
          battle={battle}
          original={original}
          nameOf={nameOf}
          onApply={(next) => {
            setChosen(next, { push: true });
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </IskFigureGroup>
  );
}
