import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { beginCorpKillmailsLogin } from '@/app/loginFlow';
import { Button, Modal, NeedsConnection } from '@/components/ui';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { SeverityIcon } from '@/components/ui/SeverityIcon';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useCharacterNames } from '@/features/character/useCharacters';
import { formatAge } from '@/lib/age';
import { useNow } from '@/lib/useNow';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { useActiveCorporationId } from '../owner';
import type { KillmailSource } from '../srpClaimTypes';
import { turnOffCorpKillmails, type CorpKillmailCallbackState } from './killmailGrant';
import { killmailStopText } from './killmailStopText';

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
  const [dialog, setDialog] = useState<'on' | 'off' | null>(null);
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useReturnedNotice();
  const { status, canManage, characterName: holder = '' } = source;
  const isHolder = source.characterId === characterId;
  const name = (characterId !== null && names.get(characterId)) || '';
  if (characterId === null || corporationId === null) return null;

  const turnOff = async () => {
    await turnOffCorpKillmails({ characterId, corporationId, asHolder: isHolder });
    onChanged();
  };
  const dismiss = () => {
    setBusy(true);
    turnOff().catch(() => {
      setBusy(false);
      setNotice(t('srp.detected.source.result.offFailed'));
    });
  };
  const turnOn = () => {
    setBusy(true);
    beginCorpKillmailsLogin(characterId, corporationId).catch(() => {
      setBusy(false);
      setDialog(null);
      setNotice(t('srp.detected.source.result.failed.generic'));
    });
  };

  return (
    <div className="space-y-2 border-b border-line px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="min-w-0 text-text-dim">
          {status === 'off' && (
            <>
              {t('srp.detected.source.off')}
              {!canManage && ` ${t('srp.detected.source.askDirector')}`}
            </>
          )}
          {status === 'on' && (
            <>
              <span className="text-text">{t('srp.detected.source.on', { name: holder })}</span>{' '}
              {source.lastReadAt === undefined
                ? t('srp.detected.source.firstRead')
                : t('srp.detected.source.lastRead', {
                    age: formatAge(Math.max(0, now - source.lastReadAt), t),
                  })}
            </>
          )}
          {status === 'stopped' && (
            <span className="flex items-start gap-1.5 text-warning">
              <SeverityIcon severity="warning" />
              {t('srp.detected.source.stopped', {
                reason: killmailStopText(t, source.stoppedReason ?? '', holder),
              })}
            </span>
          )}
        </p>
        <div className="flex flex-wrap gap-2 empty:hidden">
          {status === 'stopped' && (canManage || isHolder) && (
            <Button size="sm" disabled={busy} onClick={dismiss}>
              {t('srp.detected.source.dismiss')}
            </Button>
          )}
          {status !== 'on' && canManage && (
            <Button size="sm" aria-haspopup="dialog" onClick={() => setDialog('on')}>
              {t('srp.detected.source.turnOn')}
            </Button>
          )}
          {status === 'on' && (canManage || isHolder) && (
            <Button size="sm" aria-haspopup="dialog" onClick={() => setDialog('off')}>
              {t('srp.detected.source.turnOff')}
            </Button>
          )}
        </div>
      </div>
      {notice && (
        <p role="status" className="text-warning">
          {notice}
        </p>
      )}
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
              <dd>{t(`srp.detected.source.${fact}.text`, { name })}</dd>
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
    </div>
  );
}

function useReturnedNotice() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const names = useCharacterNames();
  const returned = (location.state as Partial<CorpKillmailCallbackState> | null)?.corpKillmailGrant;
  const [outcome, setOutcome] = useState(returned);
  const [text, setText] = useState<string | null>(null);
  const handled = useRef<typeof returned>(undefined);
  useEffect(() => {
    if (!returned || handled.current === returned) return;
    handled.current = returned;
    navigate(location.pathname + location.search, { replace: true, state: null });
  }, [returned, navigate, location.pathname, location.search]);

  const key = 'srp.detected.source.result';
  let notice = text;
  if (outcome?.status === 'cancelled') notice = t(`${key}.cancelled`);
  if (outcome?.status === 'failed') {
    notice = t(`${key}.failed.${outcome.reason ?? 'generic'}`, {
      defaultValue: t(`${key}.failed.generic`),
    });
  }
  if (outcome?.status === 'mismatch') {
    notice = t(`${key}.mismatch`, {
      authorized: outcome.authorizedName,
      expected: names.get(outcome.expectedCharacterId) ?? '',
    });
  }
  const show = (next: string) => {
    setOutcome(undefined);
    setText(next);
  };
  return [notice, show] as const;
}
