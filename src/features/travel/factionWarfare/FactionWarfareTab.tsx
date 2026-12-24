import { useTranslation } from 'react-i18next';
import {
  CachedNotice,
  DataAgeBadge,
  EmptyState,
  LoadFailedState,
  PageHeader,
  Spinner,
  TabPanel,
} from '@/components/ui';
import { useTicker } from '@/lib/ticker';
import { MINUTE_MS } from '@/lib/age';
import { useWindowedLoad } from '@/lib/useAsyncLoad';
import { useUrlParams } from '@/lib/useUrlState';
import { enumParam, optionalIdParam } from '@/lib/urlState';
import { loadFwSystems } from '../starMap/fwData';
import { useStarMapModel } from '../starMap/useStarMapModel';
import type { TravelTabProps } from '../travelTab';
import { InsurgencyView } from './InsurgencyView';
import { StatusCards } from './StatusCards';
import { insurgencyOf, isPirate, WAR_VIEWS } from './warViews';
import { loadWarfareDoc, WARFARE_OLD_AFTER_MS, WARFARE_POLL_MS } from './warfareData';
import { WarzoneView } from './WarzoneView';

const PARAMS = {
  war: enumParam(WAR_VIEWS, 'amarr-minmatar'),
  system: optionalIdParam(),
};

type Load<T> = { status: string; data: T | undefined; retry: () => void };

function pageLoad<T>(load: Load<T>) {
  return { data: load.data ?? null, failed: load.status === 'failed', retry: load.retry };
}

const isOld = (at: Date, now: number) => now - at.getTime() > WARFARE_OLD_AFTER_MS;

export function FactionWarfareTab({ tabBar, tabsId }: TravelTabProps) {
  const { t } = useTranslation();
  const [{ war: view, system }, setParams] = useUrlParams(PARAMS);
  const wars = pageLoad(useWindowedLoad('fw-systems', loadFwSystems, WARFARE_POLL_MS));
  const snapshot = pageLoad(useWindowedLoad('fw-snapshot', loadWarfareDoc, WARFARE_POLL_MS));
  const map = pageLoad(useStarMapModel());
  const insurgencies = snapshot.data?.insurgencies ?? null;
  const fetchedAt = isPirate(view)
    ? insurgencies && new Date(insurgencies.updatedAt)
    : wars.data?.fetchedAt;
  const now = useTicker(MINUTE_MS);
  const oldNotice = fetchedAt && isOld(fetchedAt, now) && (
    <CachedNotice fetchedAt={fetchedAt} refreshFailed />
  );
  const changes =
    snapshot.data && !isOld(new Date(snapshot.data.updatedAt), now) ? snapshot.data.changes : null;
  const age = fetchedAt && <DataAgeBadge date={fetchedAt} />;
  const selection = {
    age,
    selectedId: system,
    onSelect: (id: number | null) => setParams({ system: id }),
  };
  const loading = <Spinner block="panel" label={t('common.loading')} />;
  const failed = (title: string, retry: () => void) => (
    <LoadFailedState title={title} onRetry={retry} />
  );

  const body = () => {
    if (map.failed) return failed(t('travel.starMap.loadFailed'), map.retry);
    if (isPirate(view)) {
      if (snapshot.failed || (snapshot.data && !insurgencies))
        return failed(t('travel.factionWarfare.insurgencyFailed'), snapshot.retry);
      if (!map.data || !insurgencies) return loading;
      const insurgency = insurgencyOf(insurgencies.active, view);
      if (!insurgency)
        return (
          <EmptyState
            title={t('travel.factionWarfare.noInsurgency')}
            hint={t('travel.factionWarfare.noInsurgencyHint', {
              pirate: t(`travel.factionWarfare.pirate.${view}`),
            })}
          />
        );
      return (
        <>
          {oldNotice}
          <InsurgencyView
            key={view}
            pirate={view}
            insurgency={insurgency}
            model={map.data}
            {...selection}
          />
        </>
      );
    }
    if (wars.failed) return failed(t('travel.factionWarfare.warFailed'), wars.retry);
    if (!map.data || !wars.data) return loading;
    return (
      <>
        {oldNotice}
        <WarzoneView
          key={view}
          zone={view}
          systems={wars.data.values}
          model={map.data}
          changes={changes}
          days={snapshot.data?.days ?? null}
          {...selection}
        />
      </>
    );
  };

  return (
    <div className="space-y-4">
      <PageHeader title={t('travel.title')} meta={age} />
      {tabBar}
      <TabPanel
        tabsId={tabsId}
        tabId="faction-warfare"
        className="space-y-4 stream:flex stream:h-[calc(100dvh-1rem)] stream:flex-col stream:gap-3 stream:space-y-0"
      >
        <StatusCards
          view={view}
          onView={(war) => setParams({ war, system: null })}
          wars={wars.data?.values ?? null}
          insurgencies={insurgencies?.active ?? null}
        />
        {body()}
      </TabPanel>
    </div>
  );
}
