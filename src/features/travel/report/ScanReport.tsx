import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadFailedState } from '@/components/ui';
import { LiveStatus } from '@/components/ui/LiveStatus';
import type { SnapshotSource } from '@/engine/pilotList/dscanSnapshot';
import type { FleetMember } from '@/engine/pilotList/fleetPaste';
import { FOLD_ABOVE } from '@/engine/pilotList/localReport';
import { PilotListView } from '../PilotListView';
import { AddPrompt } from './AddPrompt';
import { AllShips } from './AllShips';
import { ReportHeader } from './ReportHeader';
import { SummaryPanel } from './SummaryPanel';
import { REPORT, type Audience } from './text';
import { ThreatsPanel } from './ThreatsPanel';
import { useReportModel, type ShownReport } from './useReportModel';
import { WhoIsInLocal } from './WhoIsInLocal';

export function ScanReport({
  report,
  audience,
  fleet = [],
  share,
}: {
  report: ShownReport;
  audience: Audience;
  fleet?: readonly FleetMember[];
  share?: (source: SnapshotSource) => ReactNode;
}) {
  const { t } = useTranslation();
  const model = useReportModel(report, audience, fleet);
  const { local, scan } = report;
  const { own, ships, rows, pilots, header, voice } = model;

  if (model.shipLoad.status === 'failed') {
    return (
      <LoadFailedState
        title={t('common.loadFailed.fleetBoard')}
        onRetry={model.shipLoad.retry}
        className="py-10"
      />
    );
  }

  return (
    <div className="space-y-3">
      <LiveStatus announceKey={`${local?.id}-${scan?.id}`}>
        {own && t(`${REPORT}announce`)}
      </LiveStatus>
      <ReportHeader {...header} fleet={own} ships={ships} share={share?.(model.source)} />
      <SummaryPanel
        key={`${local?.id}-${scan?.id}`}
        facts={model.facts}
        since={model.since}
        comms={model.comms}
        located={model.located}
      />
      {scan === null ? (
        own && <AddPrompt kind="scan" />
      ) : (
        <ThreatsPanel
          threats={model.threats}
          pilots={pilots ?? []}
          changes={model.changes}
          nameOf={model.nameOf}
          groupLabel={model.groupLabel}
          shipName={model.shipName}
          voice={voice}
          now={model.now}
        />
      )}
      {local !== null && pilots !== null && pilots.length > FOLD_ABOVE && (
        <WhoIsInLocal pilots={pilots} overflow={local.paste.overflow} />
      )}
      {local === null ? (
        own && <AddPrompt kind="local" />
      ) : (
        <PilotListView
          paste={local.paste}
          read={model.read}
          arrivals={model.arrivals}
          signedOut={!own}
          showHere={model.showHere}
        />
      )}
      {rows !== null && ships !== undefined && (
        <AllShips
          rows={rows}
          ships={ships}
          changes={model.changes}
          wormholeSpace={model.wormholeSpace}
          nameOf={model.nameOf}
          groupLabel={model.groupLabel}
          voice={voice}
        />
      )}
    </div>
  );
}
