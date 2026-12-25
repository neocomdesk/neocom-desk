import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FilterChip, Panel } from '@/components/ui';
import { battleHulls, type BattleSide } from '@/engine/losses/battle';
import type { RecentKill } from '@/engine/route/recentKills';
import { OrgLink, OrgLogo } from '@/features/entities';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import type { TypeLabel } from '../useTypeLabel';
import { GroupList } from './BattleGroupList';
import { BattleHullList } from './BattleHullList';
import { SideMark, type NameOf } from './battleParts';
import type { BattleView } from './battleView';
import { useLossCount, useTopRows } from './useBattleRows';

export function BattleSidePanel({
  kills,
  side,
  index,
  view,
  nameOf,
  typeLabel,
}: {
  kills: readonly RecentKill[];
  side: BattleSide;
  index: number;
  view: BattleView;
  nameOf: NameOf;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const lossCount = useLossCount();
  const [picked, setPicked] = useState<number | null>(null);
  const [lead, second, ...rest] = side.groups;
  const count = { count: side.pilots, shown: formatNumber(side.pilots) };
  const only = side.groups.find(({ id }) => id === picked);
  const groups = useMemo(() => (only ? [only] : side.groups), [only, side.groups]);
  const hulls = useMemo(
    () => battleHulls(kills, new Set(groups.map(({ id }) => id))),
    [kills, groups]
  );
  const chips = useTopRows(side.groups);
  const chosen = only && !chips.shown.includes(only) ? [...chips.shown, only] : chips.shown;
  const tally =
    side.ships + side.pods > 0
      ? t('travel.battle.lossesSummary', { losses: lossCount(side) })
      : lossCount(side);
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <OrgLogo kind={lead!.kind} id={lead!.id} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <SideMark side={index} />
            <OrgLink
              kind={lead!.kind}
              id={lead!.id}
              className="min-w-0 break-words stream:truncate"
            >
              {nameOf(lead!.id)}
            </OrgLink>
          </h3>
          <p className="text-sm text-text-dim stream:truncate">
            <span className="stream:hidden">
              {t('travel.battle.pilotsSeen', count)}
              {` · ${tally}`}
            </span>
            <span className="hidden stream:inline">
              {t('travel.battle.pilots', count)}
              {second !== undefined &&
                ` · ${[nameOf(second.id), rest.length > 0 && `+${rest.length}`].filter(Boolean).join(' ')}`}
              {` · ${tally}`}
            </span>
          </p>
        </div>
      </div>
      {side.groups.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-2 stream:hidden">
          {chosen.map(({ id, pilots }) => (
            <FilterChip
              key={id}
              label={nameOf(id)}
              count={pilots}
              countLabel={t('travel.battle.pilots', { count: pilots, shown: formatNumber(pilots) })}
              className="max-w-full overflow-hidden"
              selected={only?.id === id}
              onToggle={() => setPicked(only?.id === id ? null : id)}
            />
          ))}
          {chips.toggle}
        </div>
      )}
      <div className="@container mt-3 border-t border-line pt-3">
        {view === 'pilot' && (
          <div className="stream:hidden">
            <GroupList kills={kills} groups={groups} nameOf={nameOf} typeLabel={typeLabel} />
          </div>
        )}
        <div className={cx(view === 'pilot' && 'hidden stream:block')}>
          <BattleHullList hulls={hulls} nameOf={nameOf} typeLabel={typeLabel} />
        </div>
      </div>
    </Panel>
  );
}
