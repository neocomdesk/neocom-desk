import { useCallback, useId, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, FieldError, LoadFailedState, Panel, Spinner, TextInput } from '@/components/ui';
import { suggestionOptionClassName, suggestionPopupClassName } from '@/components/ui/controlStyles';
import { SecurityStatus } from '@/components/SecurityStatus';
import { mainFightKill } from '@/engine/losses/battle';
import { buildPickerOptions } from '@/features/route/pickerOptions';
import { useSolarSystemList } from '@/features/route/useSolarSystems';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { useCombobox } from '@/lib/useCombobox';
import { parseKillLink, parseRelatedLink } from '@/engine/losses/battleLink';
import { HOUR_MS, MINUTE_MS } from '@/lib/age';
import { useTicker } from '@/lib/ticker';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { textParam } from '@/lib/urlState';
import { useUrlParam } from '@/lib/useUrlState';
import { lookupSolarSystem } from '@/sde/solarSystems';
import { loadKillmailDetail } from '../pilotKillmailFit';
import { battlePath } from './battlePath';
import { searchFights, SYSTEM_SEARCH_DAYS } from './fightData';
import { FightFeed } from './FightFeed';
import { FightRows } from './FightRows';
import { OwnFights } from './OwnFights';
import { useTopRows } from './useBattleRows';
import { readBattleKills } from './useBattle';

type FinderState = 'idle' | 'opening' | 'unreadable';

const QUERY_PARAM = textParam();
const SUGGEST_FROM = 2;
const SUGGESTED = 8;
const RESULTS_LISTED = 10;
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

function ResultRows({
  fights,
  now,
}: {
  fights: Parameters<typeof FightRows>[0]['fights'];
  now: number;
}) {
  const { shown, toggle } = useTopRows(fights, RESULTS_LISTED);
  return (
    <>
      <FightRows fights={shown} now={now} />
      {toggle && <div className="border-t border-line px-2 pt-1 pb-2">{toggle}</div>}
    </>
  );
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
          : t('travel.battle.discover.through', { date: result.through })
      }
      padded={false}
    >
      {result.fights.length === 0 ? (
        <p className="px-3 py-2 text-sm text-text-dim">{t('travel.battle.discover.none')}</p>
      ) : (
        <ResultRows fights={result.fights} now={now} />
      )}
    </Panel>
  );
}

export function BattleFinder({ badLink }: { badLink: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [query, setQuery] = useUrlParam('q', QUERY_PARAM);
  const [typed, setTyped] = useState({ for: query, text: query });
  if (typed.for !== query) setTyped({ for: query, text: query });
  const text = typed.text;
  const setText = (next: string) => setTyped({ for: query, text: next });
  const [listOpen, setListOpen] = useState(false);
  const [state, setState] = useState<FinderState>('idle');
  const inputId = useId();
  const errorId = useId();
  const prefix = text.trim();
  const wanted = listOpen && prefix.length >= SUGGEST_FROM && !LOOKS_LIKE_LINK.test(prefix);
  const { systems } = useSolarSystemList(wanted);
  const suggestions =
    wanted && systems ? buildPickerOptions(systems, prefix, undefined, [], SUGGESTED) : [];
  const combo = useCombobox({ count: suggestions.length, open: suggestions.length > 0 });
  const error =
    state === 'unreadable'
      ? t('travel.battle.finder.unreadable')
      : badLink && state === 'idle' && text === ''
        ? t('travel.battle.finder.badLink')
        : null;

  const choose = (name: string) => {
    setText(name);
    setListOpen(false);
    combo.reset();
    setQuery(name, { push: true });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (combo.handleNavKey(event)) return;
    if (event.key === 'Escape') setListOpen(false);
    const pick = combo.activeIndex === null ? undefined : suggestions[combo.activeIndex];
    if (isEnterCommit(event) && pick) {
      event.preventDefault();
      choose(pick.name);
    }
  };

  const open = async (event: FormEvent) => {
    event.preventDefault();
    setListOpen(false);
    const entered = text.trim();
    if (state === 'opening') return;
    if (entered === '') return setQuery('', { push: true });
    const link = linkedBattlePath(entered);
    if (link === null) return setQuery(entered, { push: true });
    setState('opening');
    const path = await link.catch(() => null);
    if (path === null) setState('unreadable');
    else navigate(path);
  };

  return (
    <div className="space-y-3 stream:hidden">
      <Panel className="relative z-20">
        <form onSubmit={(event) => void open(event)} className="space-y-1">
          <label htmlFor={inputId} className="block text-sm text-text-dim">
            {t('travel.battle.finder.label')}
          </label>
          <div className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <TextInput
                id={inputId}
                className="w-full"
                autoComplete="off"
                aria-invalid={error !== null}
                aria-describedby={error === null ? undefined : errorId}
                disabled={state === 'opening'}
                value={text}
                onChange={(event) => {
                  setText(event.target.value);
                  setListOpen(true);
                  combo.reset();
                  setState('idle');
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setListOpen(false)}
                {...combo.inputProps}
              />
              {suggestions.length > 0 && (
                <ul
                  {...combo.listboxProps}
                  aria-label={t('travel.battle.finder.label')}
                  className={suggestionPopupClassName}
                >
                  {suggestions.map((option, index) => (
                    <li
                      key={option.key}
                      {...combo.optionProps(index)}
                      className={suggestionOptionClassName(index === combo.activeIndex)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => choose(option.name)}
                    >
                      <span className="min-w-0 truncate">{option.name}</span>
                      {option.security !== null && (
                        <SecurityStatus security={option.security} className="ml-1" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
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
