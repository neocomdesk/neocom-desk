import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, StatChip, StatChips } from '@/components/ui';
import { ShareShell, type OpenInApp } from '@/features/share/ShareShell';
import type { ReadSnapshot } from '@/engine/pilotList/dscanSnapshot';
import { ScanReport } from './report/ScanReport';
import { snapshotPastes } from './report/snapshotHalves';
import { useStaticReport } from './report/useStaticReport';
import { formatNumber } from '@/lib/numberLocale';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';

export type DscanShareState = { status: 'invalid' } | { status: 'ready'; snapshot: ReadSnapshot };

export function DscanShareScreen({
  state,
  expiresAt,
  openInApp,
}: {
  state: DscanShareState;
  expiresAt: number;
  openInApp?: OpenInApp;
}) {
  const { t } = useTranslation();
  const timeZone = useTimeZone();
  return (
    <ShareShell title={t('dscanShare.title')} openInApp={openInApp} wide>
      {state.status === 'invalid' ? (
        <EmptyState
          title={t('dscanShare.invalidTitle')}
          hint={t('dscanShare.invalidHint')}
          className="py-10"
        />
      ) : (
        <>
          {state.snapshot.rows.length > 0 && (
            <StatChips className="border-b border-line px-1 py-2">
              <StatChip
                label={t('dscanShare.linesLabel')}
                value={formatNumber(state.snapshot.rows.length)}
              />
            </StatChips>
          )}
          <SharedReport snapshot={state.snapshot} />
          <StatChips className="border-t border-line px-1 py-2">
            <StatChip
              label={t('dscanShare.expiresLabel')}
              value={formatTimestamp(new Date(expiresAt), timeZone)}
            />
          </StatChips>
        </>
      )}
    </ShareShell>
  );
}

function SharedReport({ snapshot }: { snapshot: ReadSnapshot }) {
  const pastes = useMemo(() => snapshotPastes(snapshot), [snapshot]);
  const report = useStaticReport({
    ...pastes,
    scanAt: snapshot.scanAt ?? 0,
    localAt: snapshot.localAt ?? 0,
    systemId: snapshot.systemId,
  });
  return (
    <div className="p-3">
      <ScanReport report={report} audience="shared" />
    </div>
  );
}
