import { useLocation } from 'react-router-dom';
import { useEntityInfoBack } from '@/features/entities/useEntityInfoBack';
import { parseInfoTab } from '@/lib/entityInfo';
import { getEntityInfoNavigator, knownKillmail } from '@/stores/entityInfoNavigator';
import { KillmailDialog } from './KillmailDialog';
import { killmailView } from './killmailView';
import { useOpenKillFit } from './useOpenKillFit';

export function KillmailInfoModal({ killmailId, hash }: { killmailId: number; hash?: string }) {
  const { search } = useLocation();
  const back = useEntityInfoBack();
  const fit = useOpenKillFit();
  const known = knownKillmail(killmailId);
  return (
    <KillmailDialog
      request={{ killmailId, hash, detail: known?.detail }}
      zkbValue={known?.value ?? null}
      closeOnBack={false}
      tabs={{
        view: killmailView(parseInfoTab(search)),
        onChange: (view) => getEntityInfoNavigator()?.setTab(view === 'killmail' ? null : view),
      }}
      onBack={back}
      onClose={() => getEntityInfoNavigator()?.close()}
      onOpenFit={(fitting) => void fit.open(fitting)}
      openFailed={fit.failed}
    />
  );
}
