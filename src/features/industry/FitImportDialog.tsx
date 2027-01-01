import { tappableRowClassName } from '@/components/ui/controlStyles';
import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, LineNumberTextArea, LiveStatus, Modal, Tooltip } from '@/components/ui';
import { loadAppraisalCatalogue } from '@/features/market/appraisalData';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CharacterBlueprint } from '@/esi/endpoints';
import type { BlueprintCatalog } from './blueprintCatalog';
import {
  fitImportGroupName,
  previewFitImport,
  splitSkipped,
  type FitImportPreview,
} from './fitImport';

interface FitImportDialogProps {
  catalog: BlueprintCatalog;
  ownedBlueprints: readonly CharacterBlueprint[];
  onApply: (preview: FitImportPreview, groupName: string) => void;
  onClose: () => void;
  initialText?: string;
}

function NamedList({ label, rows }: { label?: string; rows: string[] }) {
  const labelId = useId();
  if (rows.length === 0) return null;
  return (
    <div className="mt-2">
      {label && (
        <p id={labelId} className="text-text-dim">
          {label}
        </p>
      )}
      <ul aria-labelledby={label ? labelId : undefined}>
        {rows.map((row) => (
          <li key={row} className={label ? 'py-0.5 pl-3 break-words' : 'py-0.5 break-words'}>
            {row}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FitImportDialog({
  catalog,
  ownedBlueprints,
  onApply,
  onClose,
  initialText,
}: FitImportDialogProps) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [text, setText] = useState(() => initialText ?? '');
  const [includeCharges, setIncludeCharges] = useState(false);
  const { data: marketTypes } = useAsyncLoad(loadAppraisalCatalogue);

  const preview = useMemo(
    () =>
      text.trim() === ''
        ? null
        : previewFitImport(text, catalog, ownedBlueprints, { includeCharges }),
    [text, catalog, includeCharges, ownedBlueprints]
  );

  const rows = preview ? [...(preview.hull ? [preview.hull] : []), ...preview.items] : [];
  const planCount = rows.length;
  const groupName = preview
    ? fitImportGroupName(preview, {
        withHull: (fit, ship) => t('industry.fitImportGroupName', { fit, ship }),
        untitled: t('industry.pastedItemsGroupName'),
      })
    : '';

  const itemRow = (item: { name: string; quantity: number }) =>
    t('industry.fitImportRow', { name: item.name, quantity: item.quantity });
  const skipped = preview?.skipped ?? [];
  const split = splitSkipped(skipped, catalog, marketTypes ?? null);
  const linesOf = (name: string) => preview?.linesByName.get(name.toLowerCase()) ?? [];
  const lineRow = (lines: number[], text: string) =>
    t('industry.fitImportLine', { count: lines.length, lines: lines.join(', '), text });
  const unreadable = (preview?.unreadable ?? []).map((line) => lineRow(line.lines, line.name));
  const errorLines = new Set([
    ...(preview?.unreadable ?? []).flatMap((line) => line.lines),
    ...split.unknown.flatMap((item) => linesOf(item.name)),
  ]);
  const cannotCount = skipped.length + unreadable.length;

  return (
    <Modal
      open
      onClose={onClose}
      placement="medium"
      dirty={text.trim() !== '' && text !== (initialText ?? '')}
      title={t('industry.fitImportTitle')}
      footer={
        preview && (
          <div className="flex justify-end">
            <Tooltip content={planCount === 0 ? t('industry.fitImportApplyNothing') : null}>
              <Button
                variant="primary"
                onClick={() => {
                  if (planCount > 0) onApply(preview, groupName);
                }}
                aria-disabled={planCount === 0 || undefined}
              >
                {t('industry.fitImportApply', { count: planCount })}
              </Button>
            </Tooltip>
          </div>
        )
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1 md:sticky md:top-0 md:self-start">
          <label className="text-xs text-text-dim" htmlFor="fit-import-text">
            {t('industry.fitImportPaste')}
          </label>
          <LineNumberTextArea
            id="fit-import-text"
            value={text}
            errorLines={errorLines}
            onChange={(e) => setText(e.target.value)}
            rows={isPhone ? 8 : 14}
          />
        </div>

        <div className="min-w-0 space-y-3 border-t border-line pt-3 text-xs md:border-t-0 md:border-l md:pt-0 md:pl-3">
          <LiveStatus>
            {preview
              ? [
                  planCount === 0
                    ? t('industry.fitImportEmpty')
                    : `${t('industry.fitImportApply', { count: planCount })}.`,
                  cannotCount > 0 && t('industry.fitImportCannot', { count: cannotCount }),
                ]
                  .filter(Boolean)
                  .join(' ')
              : null}
          </LiveStatus>

          {!preview && <p className="text-text-dim">{t('industry.fitImportEmptyHint')}</p>}

          {preview?.headerFailed && (
            <p role="alert" className="text-danger">
              {t('industry.fitImportHeaderFailed')}
            </p>
          )}

          {preview && planCount === 0 && (
            <p className="text-text-dim">{t('industry.fitImportEmpty')}</p>
          )}

          {cannotCount > 0 && (
            <div>
              <p className={`${eyebrowClassName} text-warning!`}>
                {t('industry.fitImportCannot', { count: cannotCount })}
              </p>
              <NamedList label={t('industry.fitImportUnreadable')} rows={unreadable} />
              <NamedList
                label={t('industry.fitImportUnknown')}
                rows={split.unknown.map((item) => lineRow(linesOf(item.name), item.name))}
              />
              <NamedList
                label={t('industry.fitImportNoBlueprint')}
                rows={split.noBlueprint.map(itemRow)}
              />
              <NamedList rows={split.unsorted.map(itemRow)} />
            </div>
          )}

          {planCount > 0 && (
            <div>
              <p className={eyebrowClassName}>{t('industry.fitImportWillCreate')}</p>
              <p className="mt-1 text-sm font-semibold break-words">{groupName}</p>
              <ul className="mt-1">
                {rows.map((row) => (
                  <li
                    key={row === preview?.hull ? 'hull' : row.blueprintTypeID}
                    className="flex justify-between gap-2 py-0.5"
                  >
                    <span className="min-w-0 break-words">
                      {t('industry.fitImportRow', {
                        name: row.productName,
                        quantity: preview?.pastedCopies.get(row.blueprintTypeID) ?? row.quantity,
                      })}
                    </span>
                    <span className="shrink-0 tabular-nums text-text-dim">
                      {t('industry.fitImportRuns', { count: row.runs })}
                      {row.spare > 0
                        ? ` · ${t('industry.fitImportSpare', { count: row.spare })}`
                        : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {preview && (includeCharges || preview.excludedCharges.length > 0) && (
            <div>
              {preview.excludedCharges.length > 0 && (
                <>
                  <p className={eyebrowClassName}>{t('industry.fitImportCharges')}</p>
                  <ul className="mt-1">
                    {preview.excludedCharges.map((item) => (
                      <li key={item.name} className="py-0.5">
                        {item.name}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <label className={`flex items-center gap-2 text-text-dim ${tappableRowClassName}`}>
                <Checkbox
                  checked={includeCharges}
                  onChange={(e) => setIncludeCharges(e.target.checked)}
                />
                {t('industry.fitImportIncludeCharges')}
              </label>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
