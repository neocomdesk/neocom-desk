import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import {
  Button,
  FieldError,
  IconButton,
  Panel,
  SearchInput,
  Spinner,
  TextInput,
  Tooltip,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import {
  focusRingInsetClassName,
  inlineLinkClassName,
  rowInteractiveClassName,
  tappableRowClassName,
} from '@/components/ui/controlStyles';
import { filterMyFittings } from '@/engine/fittings/myFittings';
import { AppraisalBasisControls, type AppraisalBasisControlsProps } from './AppraisalBasisControls';
import type { FitPickRow, FitShoppingList } from './useFitShoppingList';

interface AppraisalFittingsCardProps {
  title: ReactNode;
  basis: AppraisalBasisControlsProps;
  list: FitShoppingList;
  loading: boolean;
  appraised: boolean;
  current: boolean;
  onAppraise: () => void;
  onClear: () => void;
  unmatchedNote: ReactNode;
}

export function AppraisalFittingsCard({
  title,
  basis,
  list,
  loading,
  appraised,
  current,
  onAppraise,
  onClear,
  unmatchedNote,
}: AppraisalFittingsCardProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const library = filterMyFittings(list.library, query);
  const reasonId = useId();
  const canAppraise = list.text !== '' && !list.blocked;
  const noneSaved = list.ready && list.library.length === 0;
  const needsHull =
    !noneSaved &&
    list.ready &&
    !list.blocked &&
    !list.resolving &&
    list.problem === null &&
    list.text === '';
  const empty = list.rows.length === 0 && !appraised;
  return (
    <Panel title={title}>
      <div className="flex flex-col gap-2">
        {!list.ready ? (
          <Spinner block="panel" label={t('common.loading')} />
        ) : (
          <>
            {list.library.length === 0 ? (
              <p id={reasonId} className="text-xs text-text-dim">
                {t('market.appraisal.fittings.noneSaved')}{' '}
                <Link to="/fittings" className={inlineLinkClassName}>
                  {t('market.appraisal.fittings.openLibrary')}
                </Link>
              </p>
            ) : (
              <>
                <SearchInput
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('market.appraisal.fittings.searchPlaceholder')}
                  aria-label={t('market.appraisal.fittings.search')}
                />
                <ul className="flex max-h-40 flex-col overflow-y-auto">
                  {library.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => list.add(row)}
                        aria-label={t('market.appraisal.fittings.add', { name: row.name })}
                        className={`flex w-full items-center gap-2 rounded-xs px-2 py-1 text-left text-xs ${tappableRowClassName} ${rowInteractiveClassName} ${focusRingInsetClassName}`}
                      >
                        <Icon.Increase className="shrink-0 text-accent" aria-hidden />
                        <span className="min-w-0 break-words text-accent">{row.name}</span>
                        <span className="ml-auto shrink-0 text-[0.6875rem] text-text-dim">
                          {row.hull}
                        </span>
                      </button>
                    </li>
                  ))}
                  {library.length === 0 && (
                    <li className="px-2 py-1 text-xs text-text-dim">
                      {t('market.appraisal.fittings.noMatches')}
                    </li>
                  )}
                </ul>
              </>
            )}
            {list.rows.length > 0 && (
              <ul className="flex flex-col divide-y divide-line border-y border-line">
                {list.rows.map((row) => (
                  <FitRow key={row.id} row={row} list={list} />
                ))}
              </ul>
            )}
          </>
        )}
        {list.problem !== null && (
          <div className="flex flex-col items-start gap-1">
            <p role="alert" className="text-xs text-danger">
              {t(`market.appraisal.fittings.problem.${list.problem}`)}
            </p>
            {list.problem === 'loadFailed' && (
              <Button size="sm" onClick={list.retry}>
                {t('common.retry')}
              </Button>
            )}
          </div>
        )}

        <AppraisalBasisControls {...basis} />

        <div className="flex flex-wrap gap-2">
          <Button
            size="md"
            variant={current ? 'ghost' : 'primary'}
            aria-describedby={needsHull || noneSaved ? reasonId : undefined}
            className="max-sm:flex-1"
            onClick={() => {
              if (canAppraise) onAppraise();
            }}
            loading={loading}
            aria-disabled={!canAppraise || undefined}
          >
            {t('market.appraisal.appraise')}
          </Button>
          <Tooltip content={empty ? t('market.appraisal.clearEmpty') : null}>
            <Button size="md" onClick={onClear} aria-disabled={empty || undefined}>
              {t('market.appraisal.clear')}
            </Button>
          </Tooltip>
        </div>

        {needsHull && (
          <p id={reasonId} className="text-[0.6875rem] text-text-dim">
            {t('market.appraisal.fittings.needsHull')}
          </p>
        )}

        {unmatchedNote}
      </div>
    </Panel>
  );
}

function FitRow({ row, list }: { row: FitPickRow; list: FitShoppingList }) {
  const { t } = useTranslation();
  const errorId = useId();
  const named = { name: row.name };
  return (
    <li className="flex flex-col gap-1 py-1.5">
      <div className="flex min-w-0 items-baseline gap-2 text-xs">
        <span className="min-w-0 break-words">{row.name}</span>
        {row.hull !== null && (
          <span className="ml-auto shrink-0 text-[0.6875rem] text-text-dim">{row.hull}</span>
        )}
      </div>
      {row.missing && (
        <p role="status" className="text-[0.6875rem] text-warning">
          {t('market.appraisal.fittings.deleted')}
        </p>
      )}
      <div className="flex items-center gap-1">
        {!row.missing && (
          <>
            <IconButton
              size="sm"
              icon={<Icon.Decrease />}
              label={t('market.appraisal.fittings.decrease', named)}
              disabled={row.invalid || row.count === 0}
              onClick={() => list.setCount(row.id, String(row.count - 1))}
            />
            <TextInput
              size="sm"
              inputMode="numeric"
              data-fit-count
              aria-label={t('market.appraisal.fittings.count', named)}
              aria-invalid={row.invalid || undefined}
              aria-describedby={row.invalid ? errorId : undefined}
              value={row.countText}
              onChange={(event) => list.setCount(row.id, event.target.value)}
              className="w-16 text-center"
            />
            <IconButton
              size="sm"
              icon={<Icon.Increase />}
              label={t('market.appraisal.fittings.increase', named)}
              disabled={row.invalid || !Number.isSafeInteger(row.count + 1)}
              onClick={() => list.setCount(row.id, String(row.count + 1))}
            />
          </>
        )}
        <IconButton
          size="sm"
          className="ml-auto"
          icon={<Icon.Close />}
          label={t('market.appraisal.fittings.remove', named)}
          onClick={() => list.remove(row.id)}
        />
      </div>
      {row.invalid && (
        <FieldError id={errorId} className="text-[0.6875rem]">
          {t('market.appraisal.fittings.badCount')}
        </FieldError>
      )}
    </li>
  );
}
