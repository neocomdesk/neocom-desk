import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  SearchInput,
  SegmentedControl,
} from '@/components/ui';
import { SelectChevron } from '@/components/ui/SelectChevron';
import {
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
  selectTriggerClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { filterMyFittings } from '@/engine/fittings/myFittings';
import type { SavedRow } from '@/features/fittings/useLibraryFittings';
import { formatAge } from '@/lib/age';
import { COARSE_POINTER_QUERY, useMediaQuery } from '@/lib/useMediaQuery';
import { recentLabel, type RecentAppraisal } from './appraisalRecent';

export type AppraisalSource = 'paste' | 'fittings';

type Tab = 'recent' | 'fittings';

export interface AppraisalLoadMenuProps {
  source: AppraisalSource;
  recent: readonly RecentAppraisal[];
  fittings: readonly SavedRow[];
  openedAt: number;
  onPickRecent: (text: string) => void;
  onClearRecent: () => void;
  onPickFitting: (row: SavedRow) => void;
}

const rowClassName = `flex w-full items-center gap-2 rounded-xs px-2 py-1 text-left text-xs ${tappableRowClassName} ${rowInteractiveClassName} ${focusRingInsetClassName}`;

export function AppraisalLoadMenu({
  source,
  recent,
  fittings,
  openedAt,
  onPickRecent,
  onClearRecent,
  onPickFitting,
}: AppraisalLoadMenuProps) {
  const { t } = useTranslation();
  const coarse = useMediaQuery(COARSE_POINTER_QUERY);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('recent');
  const [query, setQuery] = useState('');
  if (recent.length === 0 && fittings.length === 0) return null;
  const matches = filterMyFittings(fittings, query);
  const label = t('market.appraisal.load.trigger');

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    setQuery('');
    setTab(source === 'fittings' || recent.length === 0 ? 'fittings' : 'recent');
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button type="button" className={selectTriggerClassName('sm')}>
          {label}
          <SelectChevron size="sm" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={label}
        className="flex w-80 max-w-[var(--radix-popover-content-available-width)] flex-col gap-1 p-1"
      >
        <SegmentedControl
          fill
          size="sm"
          label={t('market.appraisal.load.group')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'recent', label: t('market.appraisal.load.recent') },
            { value: 'fittings', label: t('market.appraisal.load.fittings') },
          ]}
        />
        {tab === 'recent' ? (
          recent.length === 0 ? (
            <p className="px-2 py-1 text-xs text-text-dim">{t('market.appraisal.load.noRecent')}</p>
          ) : (
            <>
              <ul className="flex flex-col">
                {recent.map((entry) => {
                  const { names, more } = recentLabel(entry.text);
                  return (
                    <li key={entry.text}>
                      <button
                        type="button"
                        className={rowClassName}
                        onClick={() => {
                          setOpen(false);
                          onPickRecent(entry.text);
                        }}
                      >
                        {t(
                          more > 0
                            ? 'market.appraisal.recentLabelMore'
                            : 'market.appraisal.recentLabel',
                          {
                            names: names.join(', '),
                            count: more,
                            age: formatAge(openedAt - entry.savedAt, t),
                          }
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                className={`${rowClassName} border-t border-line text-text-dim`}
                onClick={() => {
                  setOpen(false);
                  onClearRecent();
                }}
              >
                {t('market.appraisal.clearRecent')}
              </button>
            </>
          )
        ) : fittings.length === 0 ? (
          <p className="px-2 py-1 text-xs text-text-dim">
            {t('market.appraisal.fittings.noneSaved')}{' '}
            <Link to="/fittings" className={inlineLinkClassName}>
              {t('market.appraisal.fittings.openLibrary')}
            </Link>
          </p>
        ) : (
          <>
            <SearchInput
              autoFocus={!coarse}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('market.appraisal.fittings.searchPlaceholder')}
              aria-label={t('market.appraisal.fittings.search')}
            />
            <ul className="flex max-h-60 flex-col overflow-y-auto">
              {matches.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    className={rowClassName}
                    aria-label={t('market.appraisal.fittings.add', { name: row.name })}
                    onClick={() => {
                      setOpen(false);
                      onPickFitting(row);
                    }}
                  >
                    <span className="min-w-0 break-words text-accent">{row.name}</span>
                    <span className="ml-auto shrink-0 text-[0.6875rem] text-text-dim">
                      {row.hull}
                    </span>
                  </button>
                </li>
              ))}
              {matches.length === 0 && (
                <li className="px-2 py-1 text-xs text-text-dim">
                  {t('market.appraisal.fittings.noMatches')}
                </li>
              )}
            </ul>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
