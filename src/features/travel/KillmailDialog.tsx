import { useCallback, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { Button, buttonClassName, IskAmount, LiveNote, Modal, Spinner } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { InlineError } from '@/components/ui/InlineError';
import { TabPanel, Tabs } from '@/components/ui/Tabs';
import { useTabsId } from '@/components/ui/tabPanel';
import type { Fitting } from '@/engine/fittings/types';
import type { KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import { computeNetLoss } from '@/engine/losses/netLoss';
import { useMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import { isPodTypeId } from '@/engine/podTypes';
import { cx } from '@/lib/cx';
import { isStreamMode } from '@/lib/streamMode';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { killZkillUrl, type KillmailDetail } from '@/lib/zkillboard';
import { battlePath } from './battle/battlePath';
import { KillAttackers, KillHero, KillItems } from './KillReport';
import { KillStory } from './KillStory';
import { killmailView, NEARBY_TAB, type KillmailView } from './killmailView';
import { LossSummary } from './LossSummary';
import { loadKillmailFit, type KillmailRequest } from './pilotKillmailFit';
import { useKillReport } from './useKillReport';
import { killStorySubject } from './useKillStory';
import { JITA_PRICING, useLossPrices, type LossPricing } from './useLossPrices';
import { useTypeLabel } from './useTypeLabel';

const NO_DETAIL: KillmailDetail = {
  time: '',
  systemId: null,
  victim: { ship_type_id: 0 },
  victimParty: { characterId: null, corporationId: null, shipTypeId: 0 },
  finalBlow: null,
};

export interface KillmailDialogProps {
  request: KillmailRequest;
  pricing?: LossPricing;
  fitPrice?: ReactNode;
  zkbValue?: number | null;
  openFailed?: boolean;
  titleActions?: ReactNode;
  closeOnBack?: boolean;
  onBack?: () => void;
  onClose: () => void;
  onOpenFit: (fitting: Fitting) => void;
  summary?: ReactNode;
  itemMarks?: (items: readonly KillItemGroup[]) => (line: KillItemLine) => ReactNode;
  actions?: ReactNode;
  title?: string;
  tabs?: { view: KillmailView; onChange: (view: KillmailView) => void };
}

export function KillmailDialog({
  request,
  pricing = JITA_PRICING,
  fitPrice,
  zkbValue = null,
  openFailed = false,
  titleActions,
  closeOnBack,
  onBack,
  onClose,
  onOpenFit,
  summary,
  itemMarks,
  actions,
  title,
  tabs,
}: KillmailDialogProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const { killmailId, hash, detail } = request;
  const load = useCallback(
    () =>
      loadKillmailFit({ killmailId, hash, detail }).then((result) => ({ of: killmailId, result })),
    [killmailId, hash, detail]
  );
  const shown = useKeptLoad(useKeyedLoad(String(killmailId), load)).data;
  const read = shown?.result;
  const stale = shown !== undefined && shown.of !== killmailId;
  const typeLabel = useTypeLabel();
  const report = useKillReport(read?.ok ? read.detail : NO_DETAIL);
  const loaded = read?.ok && typeLabel !== null ? { ...read, typeLabel } : null;
  const fitting = read?.ok && !isPodTypeId(read.detail.victim.ship_type_id) ? read.fitting : null;

  const ownsCost = summary === undefined;
  const pricesLoad = useLossPrices(ownsCost && read?.ok ? read.detail : null, pricing);
  const mutaplasmids = useMutaplasmidLookup();
  const lost =
    ownsCost && read?.ok && pricesLoad.data
      ? computeNetLoss({
          victim: read.detail.victim,
          prices: pricesLoad.data.prices,
          insurance: null,
          zkbValue,
          isAbyssalType: mutaplasmids?.isAbyssalType,
        }).lost
      : null;

  const subject = useMemo(
    () => (shown?.result.ok ? killStorySubject(shown.of, shown.result.detail) : null),
    [shown]
  );
  const battle =
    subject !== null && report.place && subject.attackerIds.length > 0
      ? battlePath(report.place.name, subject.time)
      : null;
  const tabsId = useTabsId();
  const nearby = tabs?.view === NEARBY_TAB;
  const heading = t('travel.killReport.title');
  const nearbyLabel = t('travel.killReport.story.tab');
  const hero = loaded && (
    <KillHero
      detail={loaded.detail}
      report={report}
      figure={
        fitPrice !== undefined
          ? { label: t('travel.killReport.fitPrice'), value: fitPrice }
          : ownsCost && (pricesLoad.status === 'loading' || (lost ?? 0) > 0)
            ? {
                label: t('travel.killReport.iskLost'),
                value: lost === null ? '…' : <IskAmount value={lost} />,
              }
            : undefined
      }
      typeLabel={loaded.typeLabel}
    />
  );
  const body = loaded && (
    <div className="grid content-start gap-x-6 gap-y-4 md:grid-cols-2">
      <div className="min-w-0 space-y-4">
        <KillAttackers detail={loaded.detail} report={report} typeLabel={loaded.typeLabel} />
        {ownsCost && (
          <LossSummary
            detail={loaded.detail}
            zkbValue={zkbValue}
            pricing={pricing}
            pricesLoad={pricesLoad}
          />
        )}
      </div>
      <div className={cx('min-w-0', summary !== undefined && 'max-md:order-first')}>
        <KillItems
          groups={loaded.items}
          typeLabel={loaded.typeLabel}
          mark={itemMarks?.(loaded.items)}
        />
      </div>
    </div>
  );

  return (
    <Modal
      open
      onClose={onClose}
      onBack={onBack}
      closeOnBack={closeOnBack}
      title={title ?? (nearby && isStreamMode() ? nearbyLabel : heading)}
      titleActions={titleActions}
      placement={phone ? 'sheet-full' : 'wide'}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {battle !== null && (
              <Link
                to={battle}
                className={buttonClassName({ size: 'sm', className: 'stream:hidden' })}
              >
                {t('travel.battle.openReport')}
              </Link>
            )}
            <ExternalLink href={killZkillUrl(killmailId)} className="text-xs">
              {t('travel.killReport.zkill')}
            </ExternalLink>
          </div>
          {openFailed && <InlineError>{t('travel.pilot.recent.openFailed')}</InlineError>}
          {fitting !== null && !nearby && (
            <Button
              variant={actions ? 'ghost' : 'primary'}
              className="ml-auto whitespace-nowrap"
              aria-disabled={stale || undefined}
              onClick={() => {
                if (!stale) onOpenFit(fitting);
              }}
            >
              {t('travel.pilot.recent.openInFittings')}
            </Button>
          )}
          {actions && (
            <div
              className={cx(
                'flex justify-end gap-2 max-sm:w-full max-sm:[&>*]:flex-1',
                fitting === null && 'ml-auto'
              )}
            >
              {actions}
            </div>
          )}
        </div>
      }
    >
      <div inert={stale} aria-busy={stale} className={cx(stale && 'opacity-50')}>
        <div className="space-y-3">
          {tabs && subject !== null && (
            <Tabs
              tabsId={tabsId}
              label={heading}
              value={tabs.view}
              onChange={(id) => tabs.onChange(killmailView(id))}
              tabs={[
                { id: 'killmail', label: heading },
                { id: NEARBY_TAB, label: nearbyLabel },
              ]}
            />
          )}
          {!nearby && hero}
          {summary}
          {loaded ? (
            nearby && subject !== null ? (
              <TabPanel
                tabsId={tabsId}
                tabId={NEARBY_TAB}
                className="md:not-stream:min-h-[min(31.5rem,55dvh)]"
              >
                <KillStory
                  subject={subject}
                  report={report}
                  typeLabel={loaded.typeLabel}
                  onUnavailableOnAir={() => tabs?.onChange('killmail')}
                />
              </TabPanel>
            ) : (
              body
            )
          ) : read === undefined || typeLabel === null ? (
            <Spinner block="page" label={t('travel.pilot.recent.fitLoading')} />
          ) : (
            <LiveNote className="text-xs text-warning">
              {t('travel.pilot.recent.fitFailed')}
            </LiveNote>
          )}
        </div>
      </div>
    </Modal>
  );
}
