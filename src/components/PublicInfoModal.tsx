import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { cx } from '@/lib/cx';
import { lazy, Suspense, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  CharacterAvatar,
  EmptyState,
  Modal,
  Spinner,
  TabPanel,
  Tabs,
  useTabsId,
  type TabItem,
} from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { guarded } from '@/app/routeChunks';
import { isNpcCharacterId, isNpcCorporationId } from '@/esi/entityIds';
import { useCharacters } from '@/features/character/useCharacters';
import { useEntityName } from '@/features/character/useEntityName';
import {
  loadPublicAllianceInfo,
  loadPublicCorporationInfo,
  type PublicAllianceInfo,
  type PublicCorporationInfo,
} from '@/features/character/publicInfoData';
import { CorporationLink } from '@/features/entities';
import { useEntityInfoBack } from '@/features/entities/useEntityInfoBack';
import { OpenInEveButton } from '@/features/openInEve/OpenInEveButton';
import { loadPilotProfile, type PilotProfile } from '@/features/travel/pilotLookup';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { allianceZkillUrl, characterZkillUrl, corporationZkillUrl } from '@/lib/zkillboard';
import {
  usePublicInfoModalStore,
  type PublicInfoKind,
  type PublicInfoRequest,
} from '@/stores/publicInfoModal';

const LazyEmploymentTab = lazy(() =>
  guarded(() => import('@/features/character/PublicInfoEmploymentTab'))
);
const LazyCorporationTab = lazy(() =>
  guarded(() => import('@/features/character/PublicInfoCorporationTab'))
);
const LazyInteractionsTab = lazy(() =>
  guarded(() => import('@/features/interactions/InteractionsTab'))
);
const LazyAllianceTab = lazy(() =>
  guarded(() => import('@/features/character/PublicInfoAllianceTab'))
);
const LazyNpcCorporationView = lazy(() =>
  guarded(() => import('@/features/standings/modal/NpcCorporationView'))
);
const LazyNpcInfoView = lazy(() => guarded(() => import('@/features/standings/modal/NpcInfoView')));
const LazyFactionModal = lazy(() =>
  guarded(() => import('@/features/standings/modal/FactionModal'))
);
const LazyPilotProfileView = lazy(() =>
  guarded(() => import('@/features/travel/PilotProfileView'))
);

type EntityRequest = PublicInfoRequest & { kind: Exclude<PublicInfoKind, 'faction'> };

type Loaded =
  | { kind: 'unknown' }
  | { kind: 'character'; profile: PilotProfile; factionId: number | undefined }
  | { kind: 'corporation'; data: PublicCorporationInfo }
  | { kind: 'alliance'; data: PublicAllianceInfo };

type PilotTab = 'character' | 'employment' | 'interactions';

async function loadEntity({ kind, id }: EntityRequest): Promise<Loaded> {
  if (kind === 'character') {
    const profile = await loadPilotProfile(id);
    if (profile === null) return { kind: 'unknown' };
    const corporation = isNpcCharacterId(id)
      ? await loadPublicCorporationInfo(profile.corporationId)
      : null;
    return { kind, profile, factionId: corporation?.faction_id };
  }
  if (kind === 'corporation') {
    const data = await loadPublicCorporationInfo(id);
    if (!data) throw new Error(`No corporation ${id}`);
    return { kind, data };
  }
  const data = await loadPublicAllianceInfo(id);
  if (!data) throw new Error(`No alliance ${id}`);
  return { kind, data };
}

function nameOf(loaded: Loaded | undefined): string | undefined {
  if (!loaded || loaded.kind === 'unknown') return undefined;
  return loaded.kind === 'character' ? loaded.profile.name : loaded.data.name;
}

function zkillUrlOf({ kind, id }: EntityRequest): string | null {
  if (kind === 'character') return isNpcCharacterId(id) ? null : characterZkillUrl(id);
  if (kind === 'corporation') return isNpcCorporationId(id) ? null : corporationZkillUrl(id);
  return allianceZkillUrl(id);
}

export function PublicInfoModal() {
  const request = usePublicInfoModalStore((state) => state.request);
  const close = usePublicInfoModalStore((state) => state.close);
  const back = useEntityInfoBack();
  if (!request) return null;
  if (request.kind === 'faction') {
    return (
      <Suspense fallback={null}>
        <LazyFactionModal id={request.id} onClose={close} onBack={back} />
      </Suspense>
    );
  }
  return <EntityDialog request={{ kind: request.kind, id: request.id }} />;
}

function EntityDialog({ request }: { request: EntityRequest }) {
  const { t } = useTranslation();
  const back = useEntityInfoBack();
  const tabsId = useTabsId();
  const isPhone = useIsPhone();
  const close = usePublicInfoModalStore((state) => state.close);
  const urlTab = usePublicInfoModalStore((state) => state.tab);
  const setUrlTab = usePublicInfoModalStore((state) => state.setTab);
  const characters = useCharacters();
  const { kind, id } = request;
  const key = `${kind}:${id}`;

  const loader = useCallback(() => loadEntity({ kind, id }), [kind, id]);
  const load = useKeyedLoad(key, loader);
  const loaded = load.data;
  const npcCharacter = kind === 'character' && isNpcCharacterId(id);
  const pilot = kind === 'character' && !npcCharacter && loaded?.kind !== 'unknown';

  const tabs: TabItem[] = [];
  if (pilot) {
    tabs.push({ id: 'character', label: t('publicInfo.overviewTab') });
    tabs.push({ id: 'employment', label: t('publicInfo.employmentTab') });
    if (
      loaded?.kind === 'character' &&
      characters.length > 0 &&
      !characters.some((c) => c.characterId === id)
    ) {
      tabs.push({ id: 'interactions', label: t('interactions.tab') });
    }
  }
  const [chosen, setChosen] = useState<{ key: string; tab: PilotTab } | null>(null);
  const offered = (tab: string | null) => tabs.some((entry) => entry.id === tab);
  const activeTab: PilotTab = offered(urlTab)
    ? (urlTab as PilotTab)
    : chosen?.key === key && offered(chosen.tab)
      ? chosen.tab
      : 'character';

  const [resultRef, , holdFocus] = useRetryFocus<HTMLDivElement>(
    activeTab !== 'character' || load.status === 'ready'
      ? 'ok'
      : load.status === 'failed'
        ? 'failed'
        : 'busy',
    key
  );
  const retry = () => {
    holdFocus();
    load.retry();
  };

  const title = nameOf(loaded) ?? t('publicInfo.title');
  const zkillUrl = loaded && loaded.kind !== 'unknown' ? zkillUrlOf(request) : null;
  const npcView = npcCharacter || (kind === 'corporation' && isNpcCorporationId(id));
  const overview =
    load.status === 'ready' ? (
      <Overview loaded={load.data} />
    ) : load.status === 'failed' ? (
      <LoadFailed onRetry={retry} />
    ) : (
      <Loading />
    );

  return (
    <Modal
      open
      onClose={close}
      title={title}
      placement={isPhone ? 'sheet-full' : npcView ? 'medium' : 'wide'}
      closeOnBack={false}
      onBack={back}
      titleActions={
        <>
          {zkillUrl && (
            <ExternalLink href={zkillUrl} className="text-xs">
              {t('publicInfo.zkillboard')}
            </ExternalLink>
          )}
          <OpenInEveButton kind="information" id={id} name={title} />
        </>
      }
    >
      <div ref={resultRef} tabIndex={-1} className="space-y-3 focus:outline-none">
        {tabs.length === 0 ? (
          overview
        ) : (
          <>
            <Tabs
              tabsId={tabsId}
              tabs={tabs}
              value={activeTab}
              onChange={(next) => {
                setChosen({ key, tab: next as PilotTab });
                setUrlTab(next);
              }}
              label={t('publicInfo.tabsLabel')}
            />
            <TabPanel tabsId={tabsId} tabId={activeTab}>
              {activeTab === 'character' && overview}
              {activeTab === 'interactions' && loaded?.kind === 'character' && (
                <Suspense fallback={<Loading />}>
                  <LazyInteractionsTab key={id} otherId={id} otherName={loaded.profile.name} />
                </Suspense>
              )}
              {activeTab === 'employment' && (
                <Suspense fallback={<Loading />}>
                  <LazyEmploymentTab characterId={id} />
                </Suspense>
              )}
            </TabPanel>
          </>
        )}
      </div>
    </Modal>
  );
}

function Loading() {
  const { t } = useTranslation();
  return <Spinner block="panel" label={t('common.loading')} />;
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <EmptyState
      title={t('common.loadFailedTitle')}
      hint={t('publicInfo.loadFailedHint')}
      className="py-8"
      action={
        <Button size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      }
    />
  );
}

function Overview({ loaded }: { loaded: Loaded }) {
  const { t } = useTranslation();
  if (loaded.kind === 'unknown') {
    return (
      <EmptyState
        title={t('publicInfo.characterUnknownTitle')}
        hint={t('publicInfo.characterUnknownHint')}
        className="py-8"
      />
    );
  }
  if (loaded.kind === 'character' && isNpcCharacterId(loaded.profile.characterId)) {
    return (
      <div className="space-y-4">
        <NpcCharacterCard profile={loaded.profile} factionId={loaded.factionId} />
        <Suspense fallback={null}>
          <LazyNpcInfoView kind="agent" id={loaded.profile.characterId} />
        </Suspense>
      </div>
    );
  }
  return (
    <Suspense fallback={<Loading />}>
      {loaded.kind === 'character' ? (
        <LazyPilotProfileView key={loaded.profile.characterId} profile={loaded.profile} inDialog />
      ) : loaded.kind === 'alliance' ? (
        <LazyAllianceTab key={loaded.data.alliance_id} data={loaded.data} />
      ) : isNpcCorporationId(loaded.data.corporation_id) ? (
        <LazyNpcCorporationView key={loaded.data.corporation_id} data={loaded.data} />
      ) : (
        <LazyCorporationTab key={loaded.data.corporation_id} data={loaded.data} />
      )}
    </Suspense>
  );
}

function NpcCharacterCard({
  profile,
  factionId,
}: {
  profile: PilotProfile;
  factionId: number | undefined;
}) {
  const { t } = useTranslation();
  const factionName = useEntityName(factionId);
  return (
    <div className="flex flex-wrap items-start gap-4 text-sm">
      <CharacterAvatar characterId={profile.characterId} size="lg" alt={profile.name} />
      <div className="min-w-0 flex-1 space-y-3">
        <span className={cx(eyebrowClassName, 'block')}>{t('publicInfo.npcAgent')}</span>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-text-dim">{t('publicInfo.corporation')}</dt>
          <dd>
            <CorporationLink id={profile.corporationId}>
              {profile.corporationName ?? `#${profile.corporationId}`}
            </CorporationLink>
          </dd>
          {factionId !== undefined && (
            <>
              <dt className="text-text-dim">{t('publicInfo.faction')}</dt>
              <dd>{factionName ?? `#${factionId}`}</dd>
            </>
          )}
        </dl>
        <p className="text-xs text-text-dim">{t('publicInfo.npcAgentHint')}</p>
      </div>
    </div>
  );
}
