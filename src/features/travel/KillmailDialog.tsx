import { useCallback, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IskAmount, LiveNote, Modal, Spinner } from '@/components/ui';
import { ExternalLink } from '@/components/ui/ExternalLink';
import { InlineError } from '@/components/ui/InlineError';
import type { Fitting } from '@/engine/fittings/types';
import type { KillItemGroup, KillItemLine } from '@/engine/losses/killItems';
import { computeNetLoss } from '@/engine/losses/netLoss';
import { useMutaplasmidLookup } from '@/features/abyssal/mutaplasmidData';
import { isPodTypeId } from '@/engine/podTypes';
import { cx } from '@/lib/cx';
import { useKeptLoad, useKeyedLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import { killZkillUrl, type KillmailDetail } from '@/lib/zkillboard';
import { KillAttackers, KillHero, KillItems } from './KillReport';
import { KillStory } from './KillStory';
import { LossSummary } from './LossSummary';
import { loadKillmailFit, type KillmailRequest } from './pilotKillmailFit';
import { useKillReport } from './useKillReport';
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
  story?: boolean;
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
  story = false,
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
          prices: pricesLoad.data,
          insurance: null,
          zkbValue,
          isAbyssalType: mutaplasmids?.isAbyssalType,
        }).lost
      : null;

  return (
    <Modal
      open
      onClose={onClose}
      onBack={onBack}
      closeOnBack={closeOnBack}
      title={title ?? t('travel.killReport.title')}
      titleActions={titleActions}
      placement={phone ? 'sheet-full' : 'wide'}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <ExternalLink href={killZkillUrl(killmailId)} className="text-xs">
            {t('travel.killReport.zkill')}
          </ExternalLink>
          {openFailed && <InlineError>{t('travel.pilot.recent.openFailed')}</InlineError>}
          {fitting !== null && (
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
          {loaded && (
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
          )}
          {summary}
          {loaded ? (
            <div
              className={cx(
                'space-y-4',
                story && 'stream:grid stream:grid-cols-3 stream:gap-x-6 stream:space-y-0'
              )}
            >
              {story && (
                <KillStory
                  className="stream:col-span-2"
                  killmailId={killmailId}
                  detail={loaded.detail}
                  report={report}
                  typeLabel={loaded.typeLabel}
                />
              )}
              <div
                className={cx(
                  'grid content-start gap-x-6 gap-y-4',
                  story ? 'md:not-stream:grid-cols-2' : 'md:grid-cols-2'
                )}
              >
                <div className="min-w-0 space-y-4">
                  <KillAttackers
                    detail={loaded.detail}
                    report={report}
                    typeLabel={loaded.typeLabel}
                  />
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
            </div>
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
