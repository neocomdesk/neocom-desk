import { useId, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, LiveStatus, SearchInput } from '@/components/ui';
import {
  focusRingInsetClassName,
  rowInteractiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import type { BlueprintCatalog, BlueprintCatalogEntry } from './blueprintCatalog';
import { searchByProductName } from './blueprintCatalog';
import { findOwnedBlueprint } from './data';
import { loadInventionSourceBlueprints } from './inventionSources';
import { useKeyedLoad } from '@/lib/useAsyncLoad';
import { IndustryActivityPill } from './IndustryActivityPill';
import type { CharacterBlueprint } from '@/esi/endpoints';

const MAX_RESULTS = 20;
const EXAMPLE_PRODUCT_TYPE_ID = 587;

interface BlueprintPickerProps {
  catalog: BlueprintCatalog;
  onPick: (entry: BlueprintCatalogEntry) => void;
  onPickInvention?: (entry: BlueprintCatalogEntry) => void;
  ownedBlueprints?: readonly CharacterBlueprint[];
  className?: string;
  firstPlan?: boolean;
}

export function BlueprintPicker({
  catalog,
  onPick,
  onPickInvention,
  ownedBlueprints = [],
  className = '',
  firstPlan = false,
}: BlueprintPickerProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();
  const example = firstPlan ? catalog.byProductTypeID.get(EXAMPLE_PRODUCT_TYPE_ID) : undefined;
  const inventionName = (entry: BlueprintCatalogEntry) =>
    t('industry.invention.planName', { blueprint: entry.blueprint.name });

  const inventable = useKeyedLoad(
    onPickInvention ? 'invention-sources' : null,
    loadInventionSourceBlueprints
  ).data;
  const results = useMemo(
    () =>
      searchByProductName(catalog, query)
        .slice(0, MAX_RESULTS)
        .flatMap((entry) => [
          { entry, invention: false },
          ...(inventable?.has(entry.blueprintTypeID) ? [{ entry, invention: true }] : []),
        ]),
    [catalog, query, inventable]
  );

  return (
    <div className={className}>
      {firstPlan && (
        <>
          <label htmlFor={inputId} className="block text-sm font-semibold text-text">
            {t('industry.firstPlan.label')}
          </label>
          <p id={hintId} className="mb-2 text-xs text-text-dim">
            {t('industry.firstPlan.hint')}
          </p>
        </>
      )}
      <SearchInput
        ref={inputRef}
        id={inputId}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('industry.searchPlaceholder')}
        aria-label={firstPlan ? undefined : t('industry.addPlan')}
        aria-describedby={firstPlan ? hintId : undefined}
        inputClassName={firstPlan ? 'border-accent-dim!' : undefined}
      />
      {example && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-2"
          onClick={() => setQuery(example.productName)}
        >
          {t('industry.firstPlan.example', { name: example.productName })}
        </Button>
      )}
      <LiveStatus>
        {query.trim() !== '' && t('industry.addPlanResults', { count: results.length })}
      </LiveStatus>
      {results.length > 0 && (
        <ul className="mt-1 max-h-56 overflow-y-auto rounded-xs border border-line bg-panel">
          {results.map(({ entry, invention }) => (
            <li
              key={`${entry.blueprintTypeID}:${invention ? 'invention' : 'build'}`}
              className="border-b border-line last:border-b-0"
            >
              <button
                type="button"
                aria-label={
                  invention
                    ? t('industry.inventionLinks.searchLabel', { name: inventionName(entry) })
                    : undefined
                }
                onClick={() => {
                  if (invention) onPickInvention?.(entry);
                  else onPick(entry);
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className={`${tappableRowClassName} flex w-full items-center justify-between gap-2 px-2 py-1.5 text-left text-xs ${rowInteractiveClassName} ${focusRingInsetClassName}`}
              >
                <span className="truncate">
                  {invention ? inventionName(entry) : entry.productName}
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {!invention && findOwnedBlueprint(ownedBlueprints, entry.blueprintTypeID) && (
                    <span className="text-[0.6875rem] font-semibold uppercase tracking-widest text-success">
                      {t('industry.blueprintOwned')}
                    </span>
                  )}
                  <IndustryActivityPill
                    activity={invention ? 'invention' : entry.blueprint.activity}
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
