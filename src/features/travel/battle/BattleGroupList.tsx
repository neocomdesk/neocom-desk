import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { Collapse } from '@/components/ui/Collapse';
import { CaretToggle } from '@/components/ui/Disclosure';
import { rowInteractiveClassName } from '@/components/ui/controlStyles';
import { isRowOwnEvent } from '@/components/ui/rowEvents';
import type { BattleGroup } from '@/engine/losses/battle';
import type { RecentKill } from '@/engine/route/recentKills';
import { OrgLink, OrgLogo } from '@/features/entities';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import type { TypeLabel } from '../useTypeLabel';
import { BattlePilots } from './BattlePilots';
import type { NameOf } from './battleParts';
import { useLossCount, useTopRows } from './useBattleRows';

interface GroupListProps {
  kills: readonly RecentKill[];
  nameOf: NameOf;
  typeLabel: TypeLabel;
  withLosses?: boolean;
}

export function GroupList({ groups, ...row }: GroupListProps & { groups: readonly BattleGroup[] }) {
  const { shown, toggle } = useTopRows(groups);
  return (
    <>
      <ul className="divide-y divide-line text-sm">
        {shown.map((group) => (
          <GroupRow key={group.id} group={group} {...row} />
        ))}
      </ul>
      {toggle}
    </>
  );
}

function GroupRow({
  group,
  kills,
  nameOf,
  typeLabel,
  withLosses = false,
}: GroupListProps & { group: BattleGroup }) {
  const { t } = useTranslation();
  const lossCount = useLossCount();
  const [open, setOpen] = useState(false);
  const hasPilots = group.pilots > 0;
  const toggle = () => setOpen(!open);
  return (
    <li>
      <div
        className={cx(
          '-mx-2 flex min-h-9 items-center gap-2 py-1 pr-2',
          hasPilots && cx('cursor-pointer', rowInteractiveClassName)
        )}
        onClick={hasPilots ? (event) => isRowOwnEvent(event) && toggle() : undefined}
      >
        {hasPilots ? (
          <CaretToggle
            dense
            expanded={open}
            label={t('travel.battle.pilotsOf', { name: nameOf(group.id) })}
            onClick={toggle}
          />
        ) : (
          <span className="w-9 shrink-0 md:w-6 touch:w-9" aria-hidden />
        )}
        <OrgLogo kind={group.kind} id={group.id} size="md" />
        <span
          className={cx('min-w-0 flex-1 items-center gap-2', withLosses ? 'grid md:flex' : 'flex')}
        >
          <span className="min-w-0 truncate md:flex-1">
            <OrgLink kind={group.kind} id={group.id}>
              {nameOf(group.id)}
            </OrgLink>
          </span>
          <span
            className={cx('shrink-0 text-xs text-text-dim tabular-nums', !withLosses && 'ml-auto')}
          >
            {t('travel.battle.pilots', { count: group.pilots, shown: formatNumber(group.pilots) })}
            {' · '}
            {withLosses
              ? lossCount(group)
              : t('travel.battle.lost', { shown: formatNumber(group.ships + group.pods) })}
          </span>
        </span>
        {withLosses && (
          <span className="w-14 shrink-0 text-right tabular-nums">
            {group.isk > 0 ? <IskAmount value={group.isk} /> : '—'}
          </span>
        )}
      </div>
      {hasPilots && (
        <Collapse open={open} closeInstantly>
          <BattlePilots kills={kills} group={group} nameOf={nameOf} typeLabel={typeLabel} />
        </Collapse>
      )}
    </li>
  );
}
