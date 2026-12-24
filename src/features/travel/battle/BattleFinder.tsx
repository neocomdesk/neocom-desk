import { useCallback, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, FieldError, LoadFailedState, Panel, Spinner, TextInput } from '@/components/ui';
import { mainFightKill } from '@/engine/losses/battle';
import { parseKillLink, parseRelatedLink } from '@/engine/losses/battleLink';
import { HOUR_MS } from '@/lib/age';
import { MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { textParam } from '@/lib/urlState';
import { useUrlParam } from '@/lib/useUrlState';
import { lookupSolarSystem, loadSolarSystemsByName } from '@/sde/solarSystems';
import { loadKillmailDetail } from '../pilotKillmailFit';
import { battlePath } from './battlePath';
import { searchFights, SYSTEM_SEARCH_DAYS } from './fightData';
import { FightFeed } from './FightFeed';
import { FightRows } from './FightRows';
import { OwnFights } from './OwnFights';
import { readBattleKills } from './useBattle';

type FinderState = 'idle' | 'opening' | 'unreadable';

const QUERY_PARAM = textParam();
const SUGGEST_FROM = 2;
const SUGGESTED = 8;
const LOOKS_LIKE_LINK = /:\/\/|zkillboard\.com|killmail/i;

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

function useSystemSuggestions(text: string): string[] {
  const prefix = text.trim().toLowerCase();
  const wanted = prefix.length >= SUGGEST_FROM && !LOOKS_LIKE_LINK.test(prefix);
  const load = useKeyedLoad(wanted ? 'systems' : null, loadSolarSystemsByName);
  if (!wanted || !load.data) return [];
  const found: string[] = [];
  for (const [key, system] of load.data) {
    if (key.startsWith(prefix)) found.push(system.name);
    if (found.length === SUGGESTED) break;
  }
  return found;
}

function SearchResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const search = useCallback(() => searchFights(query), [query]);
  const load = useKeyedLoad(query, search);
  if (load.status === 'failed')
    return <LoadFailedState title={t('travel.battle.discover.failed')} onRetry={load.retry} />;
  if (load.status !== 'ready')
    return <Spinner block="panel" showLabel label={t('travel.battle.discover.loading')} />;
  const result = load.data;
  if (result.kind === 'unknown')
    return (
      <Panel>
        <p role="status" className="text-sm text-text-dim">
          {t('travel.battle.finder.noMatch', { query })}
        </p>
      </Panel>
    );
  return (
    <Panel
      title={t('travel.battle.finder.results', { name: result.name })}
      meta={
        result.kind === 'system'
          ? t('travel.battle.finder.lastDays', { count: SYSTEM_SEARCH_DAYS })
          : undefined
      }
      padded={false}
    >
      {result.fights.length === 0 ? (
        <p className="px-3 py-2 text-sm text-text-dim">{t('travel.battle.discover.none')}</p>
      ) : (
        <FightRows fights={result.fights} now={now} />
      )}
    </Panel>
  );
}

export function BattleFinder({ badLink }: { badLink: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useUrlParam('q', QUERY_PARAM);
  const [text, setText] = useState(query);
  const [state, setState] = useState<FinderState>('idle');
  const inputId = useId();
  const errorId = useId();
  const listId = useId();
  const suggestions = useSystemSuggestions(text);
  const error =
    state === 'unreadable'
      ? t('travel.battle.finder.unreadable')
      : badLink && state === 'idle' && text === ''
        ? t('travel.battle.finder.badLink')
        : null;

  const open = async (event: FormEvent) => {
    event.preventDefault();
    const entered = text.trim();
    if (state === 'opening' || entered === '') return;
    const link = linkedBattlePath(entered);
    if (link === null) return setQuery(entered, { push: true });
    setState('opening');
    const path = await link.catch(() => null);
    if (path === null) setState('unreadable');
    else navigate(path);
  };

  return (
    <div className="space-y-3 stream:hidden">
      <Panel>
        <form onSubmit={(event) => void open(event)} className="space-y-1">
          <label htmlFor={inputId} className="block text-sm text-text-dim">
            {t('travel.battle.finder.label')}
          </label>
          <div className="flex gap-2">
            <TextInput
              id={inputId}
              className="min-w-0 flex-1"
              list={listId}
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
            <datalist id={listId}>
              {suggestions.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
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
      {query === '' ? (
        <>
          <OwnFights />
          <FightFeed />
        </>
      ) : (
        <SearchResults query={query} />
      )}
    </div>
  );
}
