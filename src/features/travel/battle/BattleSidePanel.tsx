import { useTranslation } from 'react-i18next';
import { Eyebrow, Panel } from '@/components/ui';
import type { BattleSide } from '@/engine/losses/battle';
import type { RecentKill } from '@/engine/route/recentKills';
import { OrgLink, OrgLogo } from '@/features/entities';
import { cx } from '@/lib/cx';
import { formatNumber } from '@/lib/numberLocale';
import type { TypeLabel } from '../useTypeLabel';
import { GroupList } from './BattleGroupList';
import { HullList, SideMark, type NameOf } from './battleParts';

export function BattleSidePanel({
  kills,
  side,
  index,
  narrow,
  nameOf,
  typeLabel,
}: {
  kills: readonly RecentKill[];
  side: BattleSide;
  index: number;
  narrow: boolean;
  nameOf: NameOf;
  typeLabel: TypeLabel;
}) {
  const { t } = useTranslation();
  const [lead, second, ...rest] = side.groups;
  const count = { count: side.pilots, shown: formatNumber(side.pilots) };
  return (
    <Panel>
      <div className="flex items-center gap-3">
        <OrgLogo kind={lead!.kind} id={lead!.id} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <SideMark side={index} />
            <OrgLink kind={lead!.kind} id={lead!.id} className="truncate">
              {nameOf(lead!.id)}
            </OrgLink>
          </h3>
          <p className="truncate text-sm text-text-dim">
            <span className="stream:hidden">{t('travel.battle.pilotsSeen', count)}</span>
            <span className="hidden stream:inline">
              {t('travel.battle.pilots', count)}
              {second !== undefined &&
                ` · ${[nameOf(second.id), rest.length > 0 && `+${rest.length}`].filter(Boolean).join(' ')}`}
            </span>
          </p>
        </div>
      </div>
      <div
        className={cx(
          'mt-3 grid gap-x-6 gap-y-4 border-t border-line pt-3 stream:block',
          narrow ? 'md:max-xl:grid-cols-2' : 'xl:grid-cols-[6fr_5fr]'
        )}
      >
        <section className="stream:hidden">
          <Eyebrow>{t('travel.battle.whoWasThere')}</Eyebrow>
          <GroupList kills={kills} groups={side.groups} nameOf={nameOf} typeLabel={typeLabel} />
        </section>
        <HullList hulls={side.hulls} totals={side} typeLabel={typeLabel} />
      </div>
    </Panel>
  );
}
