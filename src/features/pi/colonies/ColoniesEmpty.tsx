import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CachedEmptyState, EmptyState, Panel, buttonClassName } from '@/components/ui';
import { PLAN_PATH } from '../piPlanLink';
import { PlanetImage } from '../PlanetImage';
import type { Snapshot } from './coloniesSnapshot';

export function ColoniesEmpty({ snapshot }: { snapshot: Snapshot | null }) {
  const { t } = useTranslation();
  const planetsResult = snapshot?.planetsResult ?? null;
  if (snapshot?.planetsNeedsReauth) {
    return <EmptyState title={t('piColonies.unknownTitle')} hint={t('piColonies.unknownHint')} />;
  }
  if (!planetsResult || planetsResult.fromCache) {
    return (
      <CachedEmptyState
        result={planetsResult}
        title={t('pi.emptyTitle')}
        hint={t('pi.emptyHint')}
        fetchedTitle={t('pi.emptyFetchedTitle')}
      />
    );
  }
  return (
    <Panel padded={false}>
      <EmptyState
        title={t('piColonies.emptyTitle')}
        hint={t('piColonies.page.emptyHint')}
        icon={
          <span className="flex gap-2">
            <PlanetImage type="barren" size={40} />
            <PlanetImage type="lava" size={40} />
            <PlanetImage type="temperate" size={40} />
          </span>
        }
        action={
          <Link to={PLAN_PATH} className={buttonClassName({ variant: 'primary' })}>
            {t('piColonies.emptyAction')}
          </Link>
        }
      />
    </Panel>
  );
}
