import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, NeedsConnection } from '@/components/ui';
import { Well } from '@/components/ui/Well';
import { beginCorpSyncLogin } from '@/app/loginFlow';
import { formatAge } from '@/lib/age';
import type { ScheduledSyncRun } from '@/engine/corpTaxBook/scheduledSync';
import { returnedGrantText, useReturnedGrant } from '../returnedGrant';
import { turnOffScheduledSync } from '../taxBook/syncGrant';
import { useCharacterNames } from '@/features/character/useCharacters';
import { useBook } from './useBook';

type Notice = { tone: 'info' | 'warning'; text: string } | null;

export function AutomaticSyncSection() {
  const { t } = useTranslation();
  const { characterId, corporationId, data, verdict, canEdit, names, reload } = useBook();
  const localNames = useCharacterNames();
  const scheduled = data.scheduledSync ?? null;
  const [busy, setBusy] = useState(false);

  const [returned, clearReturned] = useReturnedGrant('corpSyncGrant', reload);
  const [offFailed, setOffFailed] = useState(false);
  const result = 'corpTaxBook.moons.autoSync.result';
  let notice: Notice = null;
  if (offFailed) notice = { tone: 'warning', text: t(`${result}.offFailed`) };
  else if (returned?.status === 'on') {
    notice = { tone: 'info', text: t(`${result}.on`, { name: returned.name }) };
  } else if (returned) {
    notice = {
      tone: returned.status === 'cancelled' ? 'info' : 'warning',
      text: returnedGrantText(t, result, returned, names.character),
    };
  }

  const isHolder = scheduled?.characterId === characterId;
  const active = scheduled?.status === 'active';
  const canTurnOff = scheduled !== null && (isHolder || verdict.isCeo);
  const replaces = active && !isHolder ? scheduled.characterName : null;

  const turnOn = () => {
    setBusy(true);
    clearReturned();
    setOffFailed(false);
    void beginCorpSyncLogin(characterId, corporationId).catch(() => setBusy(false));
  };
  const turnOff = async () => {
    setBusy(true);
    const ok = await turnOffScheduledSync({ characterId, corporationId, asCeo: !isHolder });
    setBusy(false);
    clearReturned();
    setOffFailed(!ok);
    if (ok) reload();
  };

  return (
    <section aria-labelledby="auto-sync-heading" className="space-y-2">
      <h3 id="auto-sync-heading" className={eyebrowClassName}>
        {t('corpTaxBook.moons.autoSync.title')}
      </h3>
      <p className="text-xs text-text-dim">{t('corpTaxBook.moons.autoSync.hint')}</p>
      <p
        data-testid="auto-sync-state"
        className={active || !scheduled ? 'text-text' : 'text-warning'}
      >
        {scheduled === null
          ? t('corpTaxBook.moons.autoSync.state.off')
          : active
            ? t('corpTaxBook.moons.autoSync.state.on', { name: scheduled.characterName })
            : t('corpTaxBook.moons.autoSync.state.stopped', {
                name: scheduled.characterName,
                reason: t(
                  `corpTaxBook.moons.autoSync.stopped.${scheduled.stoppedReason ?? 'unknown'}`,
                  {
                    name: scheduled.characterName,
                  }
                ),
              })}
      </p>
      {active && <p className="text-xs text-text-dim">{lastRunLine(t, scheduled.lastRun)}</p>}
      {notice && (
        <Well
          as="p"
          role="status"
          size="flat"
          tone={notice.tone === 'warning' ? 'warning' : 'neutral'}
          className={notice.tone === 'warning' ? 'text-xs text-warning' : 'text-xs text-text'}
        >
          {notice.text}
        </Well>
      )}
      {canEdit ? (
        <div className="flex flex-wrap items-center gap-2">
          {!(active && isHolder) && (
            <NeedsConnection>
              <Button size="sm" variant="primary" loading={busy} onClick={turnOn}>
                {t(
                  active || scheduled?.status === 'stopped'
                    ? 'corpTaxBook.moons.autoSync.turnOnAgain'
                    : 'corpTaxBook.moons.autoSync.turnOn',
                  { name: localNames.get(characterId) ?? names.character(characterId) }
                )}
              </Button>
            </NeedsConnection>
          )}
          {canTurnOff && active && (
            <Button size="sm" aria-disabled={busy || undefined} onClick={() => void turnOff()}>
              {isHolder
                ? t('corpTaxBook.moons.autoSync.turnOff')
                : t('corpTaxBook.moons.autoSync.revoke', { name: scheduled.characterName })}
            </Button>
          )}
          {replaces && (
            <span className="text-xs text-text-dim">
              {t('corpTaxBook.moons.autoSync.replaces', { name: replaces })}
            </span>
          )}
        </div>
      ) : (
        <p className="text-xs text-text-dim">{t('corpTaxBook.moons.autoSync.editorsOnly')}</p>
      )}
      <p className="text-[0.6875rem] text-text-dim">{t('corpTaxBook.moons.autoSync.stores')}</p>
    </section>
  );
}

function lastRunLine(t: ReturnType<typeof useTranslation>['t'], run: ScheduledSyncRun | undefined) {
  if (!run) return t('corpTaxBook.moons.autoSync.neverRan');
  const age = formatAge(Math.max(0, Date.now() - run.at), t);
  if (run.outcome === 'skipped') {
    return t('corpTaxBook.moons.autoSync.lastSkipped', {
      age,
      reason: t(`corpTaxBook.moons.autoSync.skipped.${run.reason ?? 'esi-unavailable'}`, {
        defaultValue: t('corpTaxBook.moons.autoSync.skipped.esi-unavailable'),
      }),
    });
  }
  const missing = (run.missing ?? []).map((m) => t(`corpTaxBook.moons.autoSync.missing.${m}`));
  return [
    t('corpTaxBook.moons.autoSync.lastRan', {
      age,
      rows: run.observedRows ?? 0,
      donations: run.donationsAdded ?? 0,
    }),
    ...(missing.length > 0
      ? [t('corpTaxBook.moons.autoSync.couldNotRead', { sources: missing.join(', ') })]
      : []),
  ].join(' ');
}
