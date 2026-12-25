import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { PageHeader, TabPanel } from '@/components/ui';
import { OriginCrumb } from '@/components/OriginCrumb';
import { parseBattlePath } from '@/engine/losses/battleLink';
import type { BattleLinkState } from '@/lib/shortcuts';
import type { TravelTabProps } from '../travelTab';
import { BattleFinder } from './BattleFinder';
import { BATTLES_PATH } from './battlePath';
import { BattleReport } from './BattleReport';

export function BattlesTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const { pathname, key, state } = useLocation();
  const pasted = (state as Partial<BattleLinkState> | null)?.battleLinkText;
  const path = pathname.slice(BATTLES_PATH.length).replace(/^\/+|\/+$/g, '');
  const target = parseBattlePath(path);
  return (
    <div className="space-y-4 stream:space-y-0">
      <div className="space-y-4 stream:hidden">
        <PageHeader title={t('travel.title')} />
        {tabBar}
      </div>
      <TabPanel tabsId={tabsId} tabId="battles" className="space-y-3 stream:space-y-2">
        {target === null ? (
          <BattleFinder entry={key} badLink={path !== ''} pasted={pasted} />
        ) : (
          <>
            <OriginCrumb to={BATTLES_PATH} className="-ml-2 stream:hidden">
              {t('travel.battle.openAnother')}
            </OriginCrumb>
            <BattleReport key={path} systemName={target.systemName} at={target.at} />
          </>
        )}
      </TabPanel>
    </div>
  );
}
