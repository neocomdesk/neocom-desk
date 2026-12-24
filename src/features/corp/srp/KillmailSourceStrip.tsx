import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { beginCorpKillmailsLogin } from '@/app/loginFlow';
import { Button, LiveNote, Modal, NeedsConnection } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { SeverityIcon } from '@/components/ui/SeverityIcon';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useCharacterNames } from '@/features/character/useCharacters';
import { formatAge } from '@/lib/age';
import { useNow } from '@/lib/useNow';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import type { KillmailSource } from '../srpClaimTypes';
import { returnedGrantText, useReturnedGrant } from '../returnedGrant';
import { turnOffCorpKillmails } from './killmailGrant';
import { killmailStopText } from './killmailStopText';

const RESULT = 'srp.detected.source.result';
const FACTS = ['reads', 'keeps', 'stops'] as const;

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
  const now = useNow();
  const [dialog, setDialog] = useState<'on' | 'off' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returned, clearReturned] = useReturnedGrant('corpKillmailGrant');
  const mainButton = useRef<HTMLButtonElement>(null);
  const { status, canManage, lastReadAt, late, characterName: holder = '' } = source;
  const isHolder = source.characterId === characterId;
  const nameOf = (id: number) => names.get(id) ?? '';
  const result = returned?.status === 'on' ? undefined : returned;
  if (characterId === null || corporationId === null) return null;
  if (status === 'off' && !canManage && !result) return null;

  const isOn = status === 'on';
  const failure =
    error ??
    (result?.status === 'failed' ? returnedGrantText(t, RESULT, result, nameOf) : undefined);
  const show = (message: string | null) => {
    clearReturned();
    setError(message);
  };
  const turnOff = async () => {
    await turnOffCorpKillmails({ characterId, corporationId, asHolder: isHolder });
    show(null);
    onChanged();
  };
  const dismiss = async () => {
    setBusy(true);
    try {
      await turnOff();
      mainButton.current?.focus();
    } catch {
      show(t(`${RESULT}.offFailed`));
    } finally {
      setBusy(false);
    }
  };
  const turnOn = () => {
    setBusy(true);
    beginCorpKillmailsLogin(characterId, corporationId).catch(() => {
      setBusy(false);
      setDialog(null);
      show(t(`${RESULT}.failed.generic`));
    });
  };
  const on = t('srp.detected.source.on', { name: holder });
  const lastRead =
    lastReadAt === undefined
      ? ''
      : t('srp.detected.source.lastRead', { age: formatAge(Math.max(0, now - lastReadAt), t) });
  let warning: string | undefined;
  if (isOn && late) warning = [on, t('srp.detected.source.late'), lastRead].join(' ').trim();
  if (status === 'stopped') {
    warning = t('srp.detected.source.stopped', {
      reason: killmailStopText(t, source.stoppedReason ?? '', holder),
    });
  }

  return (
    <>
      <div className="space-y-2 border-b border-line px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          {warning ? (
            <Warning>
              <p>{warning}</p>
            </Warning>
          ) : (
            <p className="min-w-0 text-text-dim">
              {isOn ? (
                <>
                  <span className="text-text">{on}</span>{' '}
                  {lastRead || t('srp.detected.source.firstRead')}
                </>
              ) : (
                t('srp.detected.source.off')
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2 empty:hidden">
            {status === 'stopped' && (canManage || isHolder) && (
              <Button size="sm" loading={busy} onClick={() => void dismiss()}>
                {t('srp.detected.source.dismiss')}
              </Button>
            )}
            {(canManage || (isOn && isHolder)) && (
              <Button
                ref={mainButton}
                size="sm"
                aria-haspopup="dialog"
                onClick={() => setDialog(isOn ? 'off' : 'on')}
              >
                {t(isOn ? 'srp.detected.source.turnOff' : 'srp.detected.source.turnOn')}
              </Button>
            )}
          </div>
        </div>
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
              <Button variant="primary" loading={busy} onClick={turnOn}>
                {t('srp.detected.source.continue')}
              </Button>
            </NeedsConnection>
          </DialogFooter>
        }
      >
        <dl className="space-y-3 text-sm">
          {FACTS.map((fact) => (
            <div key={fact} className="space-y-0.5">
              <dt className={eyebrowClassName}>{t(`srp.detected.source.${fact}.label`)}</dt>
              <dd>{t(`srp.detected.source.${fact}.text`, { name: nameOf(characterId) })}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-text-dim">{t('srp.detected.source.members')}</p>
      </Modal>
      <ConfirmDialog
        open={dialog === 'off'}
        title={t('srp.detected.source.offTitle')}
        body={t('srp.detected.source.offBody', { name: holder })}
        actionLabel={t('srp.detected.source.turnOff')}
        failedLabel={t('srp.detected.source.result.offFailed')}
        onConfirm={turnOff}
        onClose={() => setDialog(null)}
      />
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
