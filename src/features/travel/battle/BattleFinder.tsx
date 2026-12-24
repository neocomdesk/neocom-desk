import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, FieldError, Panel, TextInput } from '@/components/ui';
import { TRAVEL_TABS } from '@/app/pageTabs';
import { battleSlug, parseKillLink } from '@/engine/losses/battleLink';
import { tabPath } from '@/lib/pageTabs';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { loadKillmailDetail } from '../pilotKillmailFit';

type FinderState = 'idle' | 'opening' | 'notALink' | 'unreadable';

async function battlePathOf(kill: { killmailId: number; hash?: string }): Promise<string | null> {
  const detail = await loadKillmailDetail(kill);
  const time = Date.parse(detail?.time ?? '');
  if (detail?.systemId == null || !Number.isFinite(time)) return null;
  const system = await lookupSolarSystem(detail.systemId);
  return system ? `${tabPath(TRAVEL_TABS, 'battles')}/${battleSlug(system.name, time)}` : null;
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
    const kill = parseKillLink(text);
    if (kill === null) return setState('notALink');
    setState('opening');
    const path = await battlePathOf(kill).catch(() => null);
    if (path === null) setState('unreadable');
    else navigate(path);
  };

  return (
    <Panel title={t('travel.battle.finder.title')}>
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
