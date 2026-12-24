import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Panel, RowCaret, SegmentedControl, TypeIcon, IskAmount } from '@/components/ui';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { RowTappableContext } from '@/components/ui/tooltipHold';
import { battleGroupId, type Battle } from '@/engine/losses/battle';
import { cx } from '@/lib/cx';
import { entityInfoNavigation } from '@/lib/entityInfo';
import { formatNumber } from '@/lib/numberLocale';
import { formatTimeOfDay } from '@/lib/timestamp';
import type { TypeLabel } from '../useTypeLabel';
import { SideMark, type NameOf } from './battleParts';
import { useTopRows } from './useBattleRows';

const TOP_LOSSES = 8;
const ON_STREAM = 3;

type Order = 'biggest' | 'time';

export function BattleLosses({
  battle: { kills, sideOf },
  nameOf,
  typeLabel,
}: {
  battle: Battle;
  nameOf: NameOf;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const location = useLocation();
  const [order, setOrder] = useState<Order>('biggest');
  const ordered = useMemo(
    () => (order === 'time' ? kills : [...kills].sort((a, b) => (b.value ?? 0) - (a.value ?? 0))),
    [kills, order]
  );
  const { shown, toggle } = useTopRows(ordered, TOP_LOSSES);
  return (
    <Panel
      title={
        <>
          <span className="stream:hidden">{t('travel.battle.losses')}</span>
          <span className="hidden stream:inline">
            {t('travel.battle.biggestLosses', {
              shown: formatNumber(Math.min(ON_STREAM, kills.length)),
              total: formatNumber(kills.length),
            })}
          </span>
        </>
      }
      padded={false}
      actions={
        <SegmentedControl<Order>
          label={t('travel.battle.order')}
          size="sm"
          value={order}
          onChange={setOrder}
          options={[
            { value: 'biggest', label: t('travel.battle.biggestFirst') },
            { value: 'time', label: t('travel.battle.asItHappened') },
          ]}
        />
      }
    >
      <RowTappableContext.Provider value>
        <ul className="divide-y divide-line text-sm">
          {shown.map(({ killmailId, hash, time, victim, value }, index) => {
            const group = battleGroupId(victim);
            const side = group === null ? undefined : sideOf.get(group);
            const pilot = victim?.characterId ?? null;
            return (
              <li key={killmailId} className={cx(index >= ON_STREAM && 'stream:hidden')}>
                <Link
                  {...entityInfoNavigation(location, { kind: 'killmail', id: killmailId, hash })}
                  className={cx(
                    'group flex w-full items-center gap-3 px-3 py-1.5',
                    rowInteractiveClassName,
                    focusRingInsetClassName
                  )}
                >
                  {victim?.shipTypeId == null ? (
                    <span className="size-8 shrink-0" aria-hidden />
                  ) : (
                    <TypeIcon
                      typeId={victim.shipTypeId}
                      size={64}
                      className="size-8 shrink-0 rounded-xs border border-line bg-panel-2"
                    />
                  )}
                  <span className="min-w-0 flex-1 md:grid md:grid-cols-2 md:items-center md:gap-4">
                    <span className="block truncate font-semibold">
                      {victim?.shipTypeId == null
                        ? t('common.unknown')
                        : typeLabel(victim.shipTypeId)}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5 text-text-dim max-md:text-xs">
                      {side !== undefined && <SideMark side={side} />}
                      <span className="truncate">
                        {[pilot, group]
                          .filter((id): id is number => id !== null)
                          .map(nameOf)
                          .join(' · ')}
                      </span>
                    </span>
                  </span>
                  <span
                    className={cx(
                      'w-12 shrink-0 text-right text-text-dim tabular-nums',
                      order === 'biggest' && 'max-md:hidden'
                    )}
                  >
                    {formatTimeOfDay(new Date(time), 'UTC')}
                  </span>
                  <span className="w-14 shrink-0 text-right font-semibold tabular-nums">
                    {value == null ? t('common.unknown') : <IskAmount value={value} />}
                  </span>
                  <span className="stream:hidden">
                    <RowCaret />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </RowTappableContext.Provider>
      {toggle && <div className="border-t border-line px-2 pt-1 pb-2 stream:hidden">{toggle}</div>}
    </Panel>
  );
}
