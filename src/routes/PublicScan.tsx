import { useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { StatChip, StatChips } from '@/components/ui';
import { useMarkPublicRouteRendered } from '@/app/routeFocus';
import { classifyPilotPaste, type PilotPaste } from '@/engine/pilotList/parsePilotPaste';
import { ShareShell } from '@/features/share/ShareShell';
import { ScanReport } from '@/features/travel/report/ScanReport';
import { useStaticReport } from '@/features/travel/report/useStaticReport';
import { formatNumber } from '@/lib/numberLocale';
import type { PilotListState } from '@/lib/shortcuts';

export const PublicDscan = () => <PublicScan kind="dscan" />;
export const PublicLocal = () => <PublicScan kind="local" />;

function PublicScan({ kind }: { kind: 'dscan' | 'local' }) {
  useMarkPublicRouteRendered();
  const { t } = useTranslation();
  const given = (useLocation().state as Partial<PilotListState> | null)?.pilotListText;
  const [text] = useState(given);
  const paste = useMemo(() => (text ? classifyPilotPaste(text) : null), [text]);
  if (text === undefined || paste === null) return <Navigate to="/" replace />;
  if (paste.kind !== kind) return <Navigate to="/" replace />;
  return (
    <ShareShell
      title={t(`publicScan.${kind}Title`)}
      notice={t('publicScan.notSaved')}
      openInApp={{ path: '/travel/pilot', state: { pilotListText: text } satisfies PilotListState }}
      wide
    >
      {paste.kind === 'dscan' && (
        <StatChips className="border-b border-line px-1 py-2">
          <StatChip label={t('dscanShare.linesLabel')} value={formatNumber(paste.rows.length)} />
        </StatChips>
      )}
      <PublicReport paste={paste} />
    </ShareShell>
  );
}

function PublicReport({ paste }: { paste: PilotPaste }) {
  const [at] = useState(() => Date.now());
  const report = useStaticReport({
    scan: paste.kind === 'dscan' ? paste : null,
    local: paste.kind === 'local' ? paste : null,
    scanAt: at,
    localAt: at,
    systemId: null,
  });
  return (
    <div className="p-3">
      <ScanReport report={report} audience="public" />
    </div>
  );
}
