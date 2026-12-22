import { useCallback, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useGrantedScopesByCharacter } from '@/app/grantedScopes';
import { Spinner, TextInput } from '@/components/ui';
import { suggestionListClassName, suggestionOptionClassName } from '@/components/ui/controlStyles';
import { ESI_REGISTRY } from '@/esi/registry';
import { MIN_STRUCTURE_SEARCH_LENGTH, searchStructures } from '@/features/survey/surveyPlaces';
import { isEnterCommit } from '@/lib/isEnterCommit';
import { rankedSearch } from '@/lib/rankedSearch';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { useCombobox } from '@/lib/useCombobox';
import { LOOKUP_DEBOUNCE_MS, useDebouncedValue } from '@/lib/useDebouncedValue';
import { cx } from '@/lib/cx';
import { loadNpcStations } from '@/sde/loadMarketSde';

export interface PickedPlace {
  id: number;
  name: string;
}

const LIMIT = 8;
const SEARCH_SCOPE = ESI_REGISTRY.getCharacterSearch.scope;

export function StationPicker({
  id,
  characterId,
  picked,
  onPick,
}: {
  id: string;
  characterId: number;
  picked: PickedPlace | null;
  onPick: (place: PickedPlace) => void;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState<string | null>(null);
  const typed = query?.trim() ?? '';
  const [settled] = useDebouncedValue(typed, LOOKUP_DEBOUNCE_MS);
  const canSearch = useGrantedScopesByCharacter()?.get(characterId)?.has(SEARCH_SCOPE) === true;
  const stations = useKeyedLoad('npcStations', loadNpcStations).data ?? [];
  const searchKey =
    canSearch && typed.length >= MIN_STRUCTURE_SEARCH_LENGTH ? `${characterId}|${typed}` : null;
  const search = useCallback(async () => {
    const found = await searchStructures(characterId, settled).catch(() => []);
    return found.flatMap((p) => (p.id === null ? [] : [{ id: p.id, name: p.name }]));
  }, [characterId, settled]);
  const structures = useKeyedLoad(searchKey && settled === typed ? searchKey : null, search);
  const searching = searchKey !== null && (settled !== typed || structures.status === 'loading');

  const options: PickedPlace[] =
    typed === ''
      ? []
      : [
          ...(searchKey && settled === typed ? (structures.data ?? []) : []),
          ...rankedSearch(stations, typed, { primary: (s) => s.name, limit: LIMIT }),
        ];
  const combo = useCombobox({ count: options.length, open: options.length > 0, fallback: 0 });

  const choose = (place: PickedPlace) => {
    onPick({ id: place.id, name: place.name });
    setQuery(null);
    combo.reset();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (combo.handleNavKey(event)) return;
    if (searching && isEnterCommit(event)) return event.preventDefault();
    if (isEnterCommit(event) && combo.activeIndex !== null && options[combo.activeIndex]) {
      event.preventDefault();
      choose(options[combo.activeIndex]!);
    } else if (event.key === 'Escape' && query !== null) {
      event.preventDefault();
      event.stopPropagation();
      setQuery(null);
    }
  };

  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs text-text-dim">
        {t('fleets.readiness.station')}
      </label>
      <TextInput
        id={id}
        {...combo.inputProps}
        autoComplete="off"
        spellCheck={false}
        className="w-full"
        placeholder={t('fleets.readiness.stationPlaceholder')}
        value={query ?? picked?.name ?? ''}
        onChange={(event) => {
          setQuery(event.target.value);
          combo.reset();
        }}
        onBlur={() => setQuery(null)}
        onKeyDown={onKeyDown}
      />
      {options.length > 0 && (
        <ul
          {...combo.listboxProps}
          aria-label={t('fleets.readiness.stationOptions')}
          className={cx(suggestionListClassName, 'max-h-56 overflow-y-auto')}
        >
          {options.map((place, index) => (
            <li
              key={place.id}
              {...combo.optionProps(index)}
              className={suggestionOptionClassName(index === combo.activeIndex)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(place)}
            >
              {place.name}
            </li>
          ))}
        </ul>
      )}
      {searching && <Spinner size="sm" label={t('fleets.readiness.searching')} showLabel />}
      {!searching && typed !== '' && options.length === 0 && (
        <p className="text-xs text-text-dim">{t('fleets.readiness.noPlaces')}</p>
      )}
    </div>
  );
}
