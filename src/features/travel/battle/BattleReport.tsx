import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  CollapsiblePanel,
  EmptyState,
  LoadFailedState,
  Panel,
  SegmentedControl,
  Spinner,
  IskAmount,
  IskFigureGroup,
} from '@/components/ui';
import { formatBattleSides, parseBattleSides } from '@/engine/losses/battleLink';
import type { UrlParamCodec } from '@/lib/urlState';
import { useUrlParam } from '@/lib/useUrlState';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { formatNumber } from '@/lib/numberLocale';
import { useTypeLabel } from '../useTypeLabel';
import { GroupList } from './BattleGroupList';
import { BattleHero, BattlePlaceHeading } from './BattleHero';
import { BattleLosses } from './BattleLosses';
import { BattleSidePanel } from './BattleSidePanel';
import { useBattleView, type BattleView } from './battleView';
import { EditSidesDialog } from './EditSidesDialog';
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
  const view = useBattleView((state) => state.value);
  const setView = useBattleView((state) => state.setValue);
  useHydratedStore(useBattleView);

  if (load.status !== 'ready' || place === null || typeLabel === null) {
    const missing =
      load.status === 'notFound' ? 'notFound' : load.status === 'unknownSystem' && 'unknownSystem';
    return (
      <div className={cx('space-y-3', load.status !== 'loading' && 'stream:hidden')}>
        <Panel>
          <BattlePlaceHeading systemName={systemName} place={place} from={at} />
        </Panel>
        {load.status === 'failed' ? (
          <LoadFailedState title={t('travel.battle.failed')} onRetry={load.retry} />
        ) : missing ? (
          <EmptyState
            title={t(`travel.battle.${missing}Title`)}
            hint={t(`travel.battle.${missing}Hint`, { system: place?.name ?? systemName })}
          />
        ) : (
          <Panel>
            <Spinner block="panel" showLabel label={t('travel.battle.loading')} />
          </Panel>
        )}
      </div>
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
        nameOf={nameOf}
        onEdit={() => setEditing(true)}
        onShowOriginal={() => setChosen(null)}
      />
      <div className="flex items-center justify-end gap-2 stream:hidden">
        <span aria-hidden className="text-xs text-text-dim">
          {t('travel.battle.groupBy')}
        </span>
        <SegmentedControl<BattleView>
          label={t('travel.battle.groupBy')}
          size="sm"
          value={view}
          onChange={(next) => void setView(next)}
          options={[
            { value: 'ship', label: t('travel.battle.groupByShip') },
            { value: 'pilot', label: t('travel.battle.groupByPilot') },
          ]}
        />
      </div>
      <div className={cx('grid items-start gap-3 stream:gap-2', sideColumns(sides.length))}>
        {sides.map((side, index) => (
          <BattleSidePanel
            key={index}
            kills={battle.kills}
            side={side}
            index={index}
            view={view}
            nameOf={nameOf}
            typeLabel={typeLabel}
          />
        ))}
      </div>
      {edited === null && (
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
                  <span className="whitespace-nowrap">
                    {' · '}
                    <IskAmount value={others.isk} />
                  </span>
                )}
              </>
            }
          >
            <GroupList
              kills={battle.kills}
              groups={others.groups}
              nameOf={nameOf}
              typeLabel={typeLabel}
              withLosses
            />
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
