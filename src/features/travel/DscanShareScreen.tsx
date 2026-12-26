import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState, StatChip, StatChips } from '@/components/ui';
import { ShareShell, type OpenInApp } from '@/features/share/ShareShell';
import type { DscanRow } from '@/engine/pilotList/parsePilotPaste';
import { ScanReport } from './report/ScanReport';
import { useStaticReport } from './report/useStaticReport';
import { formatNumber } from '@/lib/numberLocale';
import { useTimeZone } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';

export type DscanShareState = { status: 'invalid' } | { status: 'ready'; rows: DscanRow[] };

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
          <StatChips className="border-b border-line px-1 py-2">
            <StatChip label={t('dscanShare.linesLabel')} value={formatNumber(state.rows.length)} />
          </StatChips>
          <SharedReport rows={state.rows} />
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

function SharedReport({ rows }: { rows: DscanRow[] }) {
  const paste = useMemo(() => ({ kind: 'dscan' as const, typeIds: [], rows, text: '' }), [rows]);
  const report = useStaticReport(paste, 0);
  return (
    <div className="p-3">
      <ScanReport report={report} audience="shared" />
    </div>
  );
}
