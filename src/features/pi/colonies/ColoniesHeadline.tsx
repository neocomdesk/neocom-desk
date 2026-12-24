import { useTranslation } from 'react-i18next';
import { IskAmount } from '@/components/ui';
import { skeletonBarClassName } from '@/components/ui/skeletonBarClassName';
import { cx } from '@/lib/cx';
import { Figures, Headline, HeadlineTitle } from '../page/parts';
import type { ColoniesView } from './coloniesView';
import { headlineText } from './colonyPageText';

function Making({ view }: { view: ColoniesView }) {
  const { t } = useTranslation();
  const { todayPerDay, withListedPerDay, excludes } = view.isk;
  if (todayPerDay === null) {
    if (view.minutes !== null) return null;
    return (
      <Figures
        figures={[
          {
            key: 'now',
            label: t('piShared.iskPerDayNow'),
            value: (
              <>
                <span className="sr-only">{t('common.loading')}</span>
                <span aria-hidden="true" className={cx(skeletonBarClassName, 'h-[1lh] w-12')} />
              </>
            ),
          },
        ]}
      />
    );
  }
  const more = withListedPerDay !== null && withListedPerDay > todayPerDay;
  const leftOut = [
    excludes.unknownColonies > 0 &&
      t('piColonies.page.notCounted.colonies', { count: excludes.unknownColonies }),
    excludes.unpricedSteps > 0 &&
      t('piColonies.page.notCounted.steps', { count: excludes.unpricedSteps }),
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
  hasColonies,
}: {
  view: ColoniesView;
  nowMs: number;
  hasColonies: boolean;
}) {
  const { t } = useTranslation();
  return (
    <Headline aside={<Making view={view} />}>
      <HeadlineTitle>
        {hasColonies ? headlineText(view, nowMs, t) : t('pi.noOwnColoniesTitle')}
      </HeadlineTitle>
      {(view.minutes === null || view.minutes > 0) && (
        <p className="min-h-4 text-xs text-text-dim">
          {view.minutes !== null && t('piColonies.page.minutes.all', { count: view.minutes })}
        </p>
      )}
    </Headline>
  );
}
