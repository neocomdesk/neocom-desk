import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, FieldError, Panel, TextInput } from '@/components/ui';
import { mainFightKill } from '@/engine/losses/battle';
import { parseKillLink, parseRelatedLink } from '@/engine/losses/battleLink';
import { HOUR_MS } from '@/lib/age';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { loadKillmailDetail } from '../pilotKillmailFit';
import { battlePath } from './battlePath';
import { readBattleKills } from './useBattle';

type FinderState = 'idle' | 'opening' | 'notALink' | 'unreadable';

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

function linkedBattlePath(text: string): Promise<string | null> | null {
  const related = parseRelatedLink(text);
  if (related) return relatedBattlePath(related);
  const kill = parseKillLink(text);
  return kill && killBattlePath(kill);
}

export function BattleFinder({ badLink }: { badLink: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [state, setState] = useState<FinderState>('idle');
  const inputId = useId();
  const errorId = useId();
  const error =
    state === 'notALink'
      ? t('travel.battle.finder.notALink')
      : state === 'unreadable'
        ? t('travel.battle.finder.unreadable')
        : badLink && state === 'idle' && text === ''
          ? t('travel.battle.finder.badLink')
          : null;

  const open = async (event: FormEvent) => {
    event.preventDefault();
    if (state === 'opening') return;
    const link = linkedBattlePath(text);
    if (link === null) return setState('notALink');
    setState('opening');
    const path = await link.catch(() => null);
    if (path === null) setState('unreadable');
    else navigate(path);
  };

  return (
    <Panel title={t('travel.battle.finder.title')} className="stream:hidden">
      <form onSubmit={(event) => void open(event)} className="max-w-xl space-y-2">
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
            disabled={state === 'opening'}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setState('idle');
            }}
          />
          <Button type="submit" variant="primary" loading={state === 'opening'}>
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
