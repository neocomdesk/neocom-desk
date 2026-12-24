import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { beginCorpKillmailsLogin } from '@/app/loginFlow';
import { Button, LiveNote, Modal, NeedsConnection } from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { IconButton } from '@/components/ui/IconButton';
import { Info } from '@/components/ui/icons';
import { InlineError } from '@/components/ui/InlineError';
import { SeverityIcon } from '@/components/ui/SeverityIcon';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useCharacterNames } from '@/features/character/useCharacters';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useOnline } from '@/stores/network';
import { useActiveCorporationId } from '../owner';
import type { KillmailSource } from '../srpClaimTypes';
import { returnedGrantText, useReturnedGrant } from '../returnedGrant';
import { turnOffCorpKillmails } from './killmailGrant';

const RESULT = 'srp.detected.source.result';
const FACTS = ['reads', 'posts', 'keeps', 'login', 'stops'] as const;
const HOLDER_GONE = ['role-lost', 'left-corp'];

export function KillmailSourceStrip({
  source,
  onChanged,
}: {
  source: KillmailSource;
  onChanged: () => void;
}) {
  const { t } = useTranslation();
  const characterId = useActiveCharacter((s) => s.activeCharacterId);
  const corporationId = useActiveCorporationId();
  const names = useCharacterNames();
  const online = useOnline();
  const [dialog, setDialog] = useState<'on' | 'info' | null>(null);
  const [busy, setBusy] = useState<'login' | 'disable' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [returned, clearReturned] = useReturnedGrant('corpKillmailGrant');
  const mainButton = useRef<HTMLButtonElement>(null);
  const { status, canManage, late, characterName: holder = '' } = source;
  const isHolder = source.characterId === characterId;
  const nameOf = (id: number) => names.get(id) ?? '';
  const result = returned?.status === 'on' ? undefined : returned;
  if (characterId === null || corporationId === null) return null;
  if (status === 'off' && !canManage && !result) return null;

  const failing = status === 'stopped' || (status === 'on' && late === true);
  const failure =
    error ??
    (result?.status === 'failed' ? returnedGrantText(t, RESULT, result, nameOf) : undefined);
  const show = (message: string | null) => {
    clearReturned();
    setError(message);
  };
  const disable = async () => {
    setBusy('disable');
    try {
      await turnOffCorpKillmails({ characterId, corporationId, asHolder: isHolder });
      show(null);
      onChanged();
      mainButton.current?.focus();
    } catch {
      show(t(`${RESULT}.offFailed`));
    } finally {
      setBusy(null);
    }
  };
  const turnOn = () => {
    setBusy('login');
    beginCorpKillmailsLogin(characterId, corporationId).catch(() => {
      setBusy(null);
      setDialog(null);
      show(t(`${RESULT}.failed.generic`));
    });
  };
  const holderGone = status === 'stopped' && HOLDER_GONE.includes(source.stoppedReason ?? '');
  const mainLabel = holderGone ? 'setup' : failing ? 'reauthorize' : 'turnOn';
  const straightToLogin = failing && !holderGone && isHolder && online;
  const actionable = status === 'off' || failing;

  if (!actionable && !failure && !result) return null;

  return (
    <>
      <div className="space-y-2 border-b border-line px-3 py-2 text-xs">
        {actionable && (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {failing ? (
              <Warning>
                <p>{t('srp.detected.source.failing', { name: holder })}</p>
              </Warning>
            ) : (
              <p className="min-w-0 text-text-dim">{t('srp.detected.source.off')}</p>
            )}
            <div className="flex flex-wrap gap-2 empty:hidden">
              {canManage && (
                <Button
                  ref={mainButton}
                  size="sm"
                  variant={failing ? 'accent' : 'ghost'}
                  loading={busy === 'login'}
                  aria-disabled={busy === 'disable'}
                  aria-haspopup={straightToLogin ? undefined : 'dialog'}
                  onClick={() => (straightToLogin ? turnOn() : setDialog('on'))}
                >
                  {t(`srp.detected.source.${mainLabel}`)}
                </Button>
              )}
              {failing && (canManage || isHolder) && (
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    loading={busy === 'disable'}
                    aria-disabled={busy === 'login'}
                    onClick={() => void disable()}
                  >
                    {t('srp.detected.source.disable')}
                  </Button>
                  <IconButton
                    size="sm"
                    variant="plain"
                    icon={<Info aria-hidden size={16} />}
                    label={t('srp.detected.source.disableInfo.title')}
                    aria-haspopup="dialog"
                    onClick={() => setDialog('info')}
                  />
                </div>
              )}
            </div>
          </div>
        )}
        {failure && <InlineError>{failure}</InlineError>}
        {result?.status === 'cancelled' && (
          <LiveNote className="text-text-dim">
            {returnedGrantText(t, RESULT, result, nameOf)}
          </LiveNote>
        )}
        {result?.status === 'mismatch' && (
          <Warning>
            <LiveNote>{returnedGrantText(t, RESULT, result, nameOf)}</LiveNote>
          </Warning>
        )}
      </div>
      <Modal
        open={dialog === 'on'}
        onClose={() => setDialog(null)}
        title={t('srp.detected.source.turnOn')}
        footer={
          <DialogFooter>
            <Button onClick={() => setDialog(null)}>{t('communities.cancel')}</Button>
            <NeedsConnection>
              <Button variant="primary" loading={busy === 'login'} onClick={turnOn}>
                {t('srp.detected.source.continue')}
              </Button>
            </NeedsConnection>
          </DialogFooter>
        }
      >
        <p className="text-sm">{t('srp.detected.source.lead')}</p>
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 divide-y divide-line border-t border-line text-sm">
          {FACTS.map((fact) => (
            <div
              key={fact}
              className="col-span-2 grid grid-cols-subgrid items-baseline py-2 last:pb-0"
            >
              <dt className={eyebrowClassName}>{t(`srp.detected.source.${fact}.label`)}</dt>
              <dd>{t(`srp.detected.source.${fact}.text`, { name: nameOf(characterId) })}</dd>
            </div>
          ))}
        </dl>
      </Modal>
      <Modal
        open={dialog === 'info'}
        onClose={() => setDialog(null)}
        title={t('srp.detected.source.disableInfo.title')}
      >
        <p className="text-sm">{t('srp.detected.source.disableInfo.text')}</p>
      </Modal>
    </>
  );
}

function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-1.5 text-warning">
      <SeverityIcon severity="warning" />
      {children}
    </div>
  );
}
