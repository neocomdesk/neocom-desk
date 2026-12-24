import { useTranslation } from 'react-i18next';
import { Eyebrow, TypeIcon, IskAmount } from '@/components/ui';
import type { BattleHull, LossTotals } from '@/engine/losses/battle';
import { ItemInfoLink } from '@/features/entities';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import type { TypeLabel } from '../useTypeLabel';
import { SIDE_LETTERS, sideFill } from './sideStyle';
import { useLossCount, useTopRows } from './useBattleRows';

const TOP_ON_STREAM = 3;

export type NameOf = (id: number) => string;

export function SideMark({ side }: { side: number | undefined }) {
  const { t } = useTranslation();
  const letter = side === undefined ? undefined : SIDE_LETTERS[side];
  return (
    <span
      role="img"
      aria-label={
        letter === undefined ? t('travel.battle.others') : t('travel.battle.side', { side: letter })
      }
      className={cx(
        'grid size-5 shrink-0 place-items-center rounded-full text-xs font-bold text-accent-contrast',
        sideFill(side)
      )}
    >
      {letter}
    </span>
  );
}

export function HullList({
  hulls,
  totals,
  typeLabel,
}: {
  hulls: readonly BattleHull[];
  totals: LossTotals;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const lossCount = useLossCount();
  const { shown, toggle } = useTopRows(hulls);
  const offStream = hulls.length - TOP_ON_STREAM;
  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <Eyebrow>
          <span className="stream:hidden">{t('travel.battle.shipsLost')}</span>
          <span className="hidden stream:inline">{t('travel.battle.topShipsLost')}</span>
        </Eyebrow>
        {hulls.length > 0 && (
          <span className="text-xs text-text-dim tabular-nums">{lossCount(totals)}</span>
        )}
      </div>
      {hulls.length === 0 && (
        <p className="py-1.5 text-sm text-text-dim">{t('travel.battle.noLosses')}</p>
      )}
      <ul className="divide-y divide-line text-sm">
        {shown.map((hull, index) => (
          <li
            key={hull.shipTypeId}
            className={cx(
              'flex items-center gap-2 py-1',
              index >= TOP_ON_STREAM && 'stream:hidden'
            )}
          >
            <TypeIcon
              typeId={hull.shipTypeId}
              size={64}
              className="size-8 shrink-0 rounded-xs border border-line bg-panel-2"
            />
            <span className="flex min-w-0 flex-1 gap-1.5">
              <ItemInfoLink typeId={hull.shipTypeId} className="truncate">
                {typeLabel(hull.shipTypeId)}
              </ItemInfoLink>
              <span className="shrink-0 text-text-dim">×{formatNumber(hull.count)}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <IskAmount value={hull.isk} />
            </span>
          </li>
        ))}
      </ul>
      {toggle}
      {offStream > 0 && (
        <p className="hidden pt-1 text-xs text-text-dim stream:block">
          {t('travel.battle.moreTypes', { count: offStream })}
        </p>
      )}
    </section>
  );
}
