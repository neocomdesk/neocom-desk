import { useId, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, FieldError, IconButton, Panel, Spinner, TextInput } from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { AppraisalBasisControls, type AppraisalBasisControlsProps } from './AppraisalBasisControls';
import type { FitPickRow, FitShoppingList } from './useFitShoppingList';

interface AppraisalFittingsCardProps {
  actions: ReactNode;
  basis: AppraisalBasisControlsProps;
  list: FitShoppingList;
  loading: boolean;
  current: boolean;
  onAppraise: () => void;
  onClear: () => void;
  unmatchedNote: ReactNode;
}

export function AppraisalFittingsCard({
  actions,
  basis,
  list,
  loading,
  current,
  onAppraise,
  onClear,
  unmatchedNote,
}: AppraisalFittingsCardProps) {
  const { t } = useTranslation();
  const reasonId = useId();
  const canAppraise = list.text !== '' && !list.blocked;
  const needsHull =
    list.ready && !list.blocked && !list.resolving && list.problem === null && list.text === '';
  return (
    <Panel title={t('market.appraisal.load.fittings')} actions={actions}>
      <div className="flex flex-col gap-2">
        {!list.ready ? (
          <Spinner block="panel" label={t('common.loading')} />
        ) : (
          list.rows.length > 0 && (
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {list.rows.map((row) => (
                <FitRow
                  key={row.id}
                  row={row}
                  list={list}
                  onRemove={() => (list.rows.length === 1 ? onClear() : list.remove(row.id))}
                />
              ))}
            </ul>
          )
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
            aria-describedby={needsHull ? reasonId : undefined}
            className="max-sm:flex-1"
            onClick={() => {
              if (canAppraise) onAppraise();
            }}
            loading={loading}
            aria-disabled={!canAppraise || undefined}
          >
            {t('market.appraisal.appraise')}
          </Button>
          <Button size="md" onClick={onClear}>
            {t('market.appraisal.clear')}
          </Button>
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

function FitRow({
  row,
  list,
  onRemove,
}: {
  row: FitPickRow;
  list: FitShoppingList;
  onRemove: () => void;
}) {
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
          onClick={onRemove}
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
