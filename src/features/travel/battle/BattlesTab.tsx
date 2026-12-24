import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { PageHeader, TabPanel, entityLinkClassName } from '@/components/ui';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { parseBattlePath } from '@/engine/losses/battleLink';
import { tabPath } from '@/lib/pageTabs';
import type { TravelTabProps } from '../travelTab';
import { BattleFinder } from './BattleFinder';
import { BattleReport } from './BattleReport';

const HOME = tabPath(TRAVEL_TABS, 'battles');

export function BattlesTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const path = pathname.slice(HOME.length).replace(/^\/+|\/+$/g, '');
  const target = parseBattlePath(path);
  return (
    <div className="space-y-4 stream:space-y-0">
      <div className="space-y-4 stream:hidden">
        <PageHeader title={t('travel.title')} />
        {tabBar}
      </div>
      <TabPanel tabsId={tabsId} tabId="battles" className="space-y-3 stream:space-y-2">
        {target === null ? (
          <BattleFinder badLink={path !== ''} />
        ) : (
          <>
            <p className="text-sm stream:hidden">
              <Link to={HOME} className={entityLinkClassName()}>
                ‹ {t('travel.battle.openAnother')}
              </Link>
            </p>
            <BattleReport key={path} systemName={target.systemName} at={target.at} />
          </>
        )}
      </TabPanel>
    </div>
  );
}
