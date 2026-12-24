import { useCallback, useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { Button, FieldError, Panel, TextInput } from '@/components/ui';
import { mainFightKill } from '@/engine/losses/battle';
import { parseKillLink, parseRelatedLink } from '@/engine/losses/battleLink';
import { HOUR_MS } from '@/lib/age';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { loadKillmailDetail } from '../pilotKillmailFit';
import { battlePath } from './battlePath';
import { readBattleKills } from './useBattle';

async function killBattlePath(kill: { killmailId: number; hash?: string }): Promise<string | null> {
  const detail = await loadKillmailDetail(kill);
  const time = Date.parse(detail?.time ?? '');
  if (detail?.systemId == null || !Number.isFinite(time)) return null;
  const system = await lookupSolarSystem(detail.systemId);
  return system ? battlePath(system.name, time) : null;
}

async function relatedBattlePath({
  systemId,
  hour,
}: {
  systemId: number;
  hour: number;
}): Promise<string | null> {
  const system = await lookupSolarSystem(systemId);
  if (!system) return null;
  const { kills } = await readBattleKills(system, hour, (all) => {
    const main = mainFightKill(all, hour, HOUR_MS);
    return main ? [main] : [];
  });
  return battlePath(system.name, kills[0]?.time ?? hour);
}

function linkedBattlePath(text: string): (() => Promise<string | null>) | null {
  const related = parseRelatedLink(text);
  if (related) return () => relatedBattlePath(related);
  const kill = parseKillLink(text);
  return kill && (() => killBattlePath(kill));
}

export function BattleFinder({
  entry,
  badLink,
  pasted = '',
}: {
  entry: string;
  badLink: boolean;
  pasted?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState<string | null>(null);
  const [handledEntry, setHandledEntry] = useState<string | null>(null);
  if (pasted !== '' && handledEntry !== entry) {
    setHandledEntry(entry);
    setText(pasted);
    setSubmitted(pasted);
  }
  const inputId = useId();
  const errorId = useId();
  const readPath = useMemo(
    () => (submitted === null ? null : linkedBattlePath(submitted)),
    [submitted]
  );
  const load = useCallback(async () => {
    const path = await readPath?.();
    if (!path) throw new Error('No battle at that link');
    return path;
  }, [readPath]);
  const battle = useKeyedLoad(readPath && submitted, load);

  if (battle.status === 'ready') return <Navigate to={battle.data} replace={pasted !== ''} />;

  const opening = battle.status === 'loading';
  const error =
    submitted !== null && readPath === null
      ? t('travel.battle.finder.notALink')
      : battle.status === 'failed'
        ? t('travel.battle.finder.unreadable')
        : badLink && submitted === null && text === ''
          ? t('travel.battle.finder.badLink')
          : null;

  const open = (event: FormEvent) => {
    event.preventDefault();
    if (battle.status === 'failed') battle.retry();
    else setSubmitted(text);
  };

  return (
    <Panel title={t('travel.battle.finder.title')} className="stream:hidden">
      <form onSubmit={open} className="max-w-xl space-y-2">
        <label htmlFor={inputId} className="block text-sm text-text-dim">
          {t('travel.battle.finder.label')}
        </label>
        <div className="flex gap-2">
          <TextInput
            id={inputId}
            className="min-w-0 flex-1"
            placeholder="https://zkillboard.com/kill/…"
            autoComplete="off"
            aria-invalid={error !== null}
            aria-describedby={error === null ? undefined : errorId}
            disabled={opening}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setSubmitted(null);
            }}
          />
          <Button type="submit" variant="primary" loading={opening}>
            {t('travel.battle.finder.open')}
          </Button>
        </div>
        {error !== null && (
          <FieldError id={errorId} className="block">
            {error}
          </FieldError>
        )}
      </form>
    </Panel>
  );
}
