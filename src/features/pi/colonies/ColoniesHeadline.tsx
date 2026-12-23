import { useTranslation } from 'react-i18next';
import { FilterChip, IskAmount } from '@/components/ui';
import { Figures, Headline, HeadlineTitle } from '../page/parts';
import type { ColoniesView } from './coloniesView';
import { headlineText } from './colonyPageText';

function Making({ view }: { view: ColoniesView }) {
  const { t } = useTranslation();
  const { todayPerDay, withListedPerDay, excludes } = view.isk;
  if (todayPerDay === null) return null;
  const more = withListedPerDay !== null && withListedPerDay > todayPerDay;
  const leftOut = [
    excludes.unknownColonies > 0 &&
      t('piColonies.page.notCounted.colonies', { count: excludes.unknownColonies }),
    excludes.unpricedSteps > 0 &&
      t('piColonies.page.notCounted.steps', { count: excludes.unpricedSteps }),
    excludes.altColonies > 0 && t('piColonies.page.notCounted.alts'),
  ].filter((item) => item !== false);
  return (
    <div>
      <Figures
        figures={[
          {
            key: 'now',
            label: t('piShared.iskPerDayNow'),
            value: <IskAmount value={todayPerDay} decimals={0} />,
          },
          ...(more
            ? [
                {
                  key: 'done',
                  label: t('piColonies.page.allDone'),
                  value: <IskAmount value={withListedPerDay} decimals={0} />,
                  good: true,
                },
              ]
            : []),
        ]}
      />
      {leftOut.length > 0 && (
        <p className="text-xs text-text-dim">
          {t('piColonies.page.notCounted.line', { items: leftOut.join(', ') })}
        </p>
      )}
    </div>
  );
}

export function ColoniesHeadline({
  view,
  nowMs,
  hasOwn,
  altsShown,
  altCount,
  onToggleAlts,
}: {
  view: ColoniesView;
  nowMs: number;
  hasOwn: boolean;
  altsShown: boolean;
  altCount: number | null;
  onToggleAlts: () => void;
}) {
  const { t } = useTranslation();
  const alone = !hasOwn && view.due.alts === 0;
  return (
    <Headline
      aside={
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <Making view={view} />
          {altCount !== null && (
            <FilterChip
              label={t('piColonies.page.showAlts')}
              count={altCount > 0 ? altCount : undefined}
              countLabel={
                altCount > 0 ? t('piColonies.statusFilter.count', { count: altCount }) : undefined
              }
              selected={altsShown}
              onToggle={onToggleAlts}
              size="sm"
            />
          )}
        </div>
      }
    >
      <HeadlineTitle>
        {alone ? t('pi.noOwnColoniesTitle') : headlineText(view, nowMs, t)}
      </HeadlineTitle>
      {(!view.minutes || view.minutes.own > 0) && (
        <p className="min-h-4 text-xs text-text-dim">
          {view.minutes &&
            t(altsShown ? 'piColonies.page.minutes.own' : 'piColonies.page.minutes.all', {
              count: view.minutes.own,
            })}
        </p>
      )}
    </Headline>
  );
}
