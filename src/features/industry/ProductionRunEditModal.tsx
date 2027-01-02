import { eyebrowClassName } from '@/components/ui/eyebrowClassName';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { db, type ProductionRunRecord } from '@/db';
import { removeProductionOrderWatch, removeProductionSaleLink, scheduleSync } from '@/sync';
import { Button, FieldError, IconButton, Modal } from '@/components/ui';
import { Pill } from '@/components/ui/Pill';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { Field, Fields } from '@/components/ui/Fields';
import * as Icon from '@/components/ui/icons';
import { Checkbox } from '@/components/ui/Checkbox';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import type { BuiltInputOffer } from '@/engine/industry/usedRuns';
import { sum } from '@/engine/math';
import { SourcingInput } from './SourcingInput';
import type { ProductionRunSummary } from './productionRunSummary';
import { validateProductionRunInput, type ProductionRunInput } from './productionRunInput';
import { formatIsk } from '@/lib/isk';
import { formatCount } from '@/lib/formatCount';
import { unmaskNumber } from '@/lib/numberMask';

type BuiltInput = BuiltInputOffer & { name: string };

interface RunForm {
  quantity: string;
  materialCost: string;
  jobFee: string;
}

const EMPTY_FORM: RunForm = { quantity: '', materialCost: '', jobFee: '' };

type FormRun = Pick<ProductionRunRecord, 'quantity' | 'materialCost' | 'jobFee' | 'usedRuns'>;

function builtCostOf(run: FormRun | null): number {
  return sum(run?.usedRuns?.map((used) => used.cost) ?? []);
}

function runForm(run: FormRun): RunForm {
  return {
    quantity: String(run.quantity),
    materialCost: String(Math.round(run.materialCost - builtCostOf(run))),
    jobFee: String(Math.round(run.jobFee)),
  };
}

export function ProductionRunEditModal({
  characterId,
  row,
  onClose,
  onDelete,
}: {
  characterId: number;
  row: ProductionRunSummary | undefined;
  onClose: () => void;
  onDelete: (runId: string) => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const [dirty, setDirty] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  async function saveEdit({ quantity, materialCost, jobFee }: ProductionRunInput) {
    if (!row) return;
    setSaveFailed(false);
    try {
      await db.productionRuns.put({
        ...row.run,
        quantity,
        materialCost,
        jobFee,
        totalCost: materialCost + jobFee,
        updatedAt: Date.now(),
      });
    } catch {
      setSaveFailed(true);
      return;
    }
    scheduleSync(characterId, { collections: ['productionRuns'] });
    setDirty(false);
    onClose();
  }

  return (
    <Modal
      open={row !== undefined}
      onClose={onClose}
      title={t('industry.editProductionRun')}
      dirty={dirty}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button variant="primary" type="submit" form={formId}>
            {t('industry.saveProductionRun')}
          </Button>
        </DialogFooter>
      }
    >
      {row && (
        <div className="space-y-4">
          <ProductionRunForm
            key={row.run.id}
            formId={formId}
            initial={row.run}
            onSubmit={(input) => void saveEdit(input)}
            onDirtyChange={setDirty}
          />
          {saveFailed && <InlineError>{t('industry.productionRunSaveError')}</InlineError>}
          {row.quantityUsed > 0 && (
            <p className="text-[0.6875rem] text-text-dim">
              {t('industry.usedBadge', { count: row.quantityUsed })}:{' '}
              {t('industry.usedCostNote', { cost: formatIsk(row.run.totalCost - row.netCost) })}
            </p>
          )}
          {(row.saleLinks.length > 0 || row.orderWatches.length > 0) && (
            <div className="space-y-1 border-t border-line pt-3">
              <p className={eyebrowClassName}>{t('industry.linkedSales')}</p>
              <ul className="space-y-1">
                {row.saleLinks.map((link) => (
                  <li
                    key={link.id}
                    className="flex items-center justify-between gap-2 text-[0.6875rem]"
                  >
                    <span className="flex items-center gap-1.5">
                      {t('industry.linkedSaleRow', {
                        quantity: link.quantity,
                        price: formatIsk(link.unitPrice),
                      })}
                      {link.auto && <Pill outlined>{t('industry.autoLinked')}</Pill>}
                      {link.contractId !== undefined && ` (${t('industry.contractSale')})`}
                      {link.transactionId === undefined &&
                        link.contractId === undefined &&
                        ` (${t('industry.manualSale')})`}
                    </span>
                    <IconButton
                      size="sm"
                      variant="plain"
                      icon={<Icon.Close />}
                      label={t('industry.unlinkSale')}
                      onClick={() => void removeProductionSaleLink(characterId, link.id)}
                    />
                  </li>
                ))}
                {row.orderWatches.map((watch) => (
                  <li
                    key={watch.id}
                    className="flex items-center justify-between gap-2 text-[0.6875rem]"
                  >
                    <span>
                      {t('industry.watchedOrderRow', {
                        filled: watch.filled,
                        total: watch.initialVolumeRemain,
                        price: formatIsk(watch.unitPrice),
                        status: watch.closed
                          ? t('industry.watchedOrderClosed')
                          : t('industry.watchedOrderOpen'),
                      })}
                    </span>
                    <IconButton
                      size="sm"
                      variant="plain"
                      icon={<Icon.Close />}
                      label={t('industry.unwatchOrder')}
                      onClick={() => void removeProductionOrderWatch(characterId, watch.id)}
                    />
                  </li>
                ))}
              </ul>
              {row.saleLinks.some((link) => link.auto) && (
                <p className="text-[0.6875rem] text-text-dim">{t('industry.autoLinkedHint')}</p>
              )}
            </div>
          )}
          <Button variant="danger" onClick={() => onDelete(row.run.id)}>
            <Icon.Close /> {t('industry.deleteProductionRun')}
          </Button>
        </div>
      )}
    </Modal>
  );
}

interface ProductionRunFormProps {
  hint?: string;
  formId?: string;
  onDirtyChange?: (dirty: boolean) => void;
  initial: FormRun | null;
  onSubmit: (input: ProductionRunInput) => void;
  submitLabel?: string;
  builtInputs?: readonly BuiltInput[];
}

export function ProductionRunForm({
  hint,
  formId,
  onDirtyChange,
  initial,
  onSubmit,
  submitLabel,
  builtInputs = [],
}: ProductionRunFormProps) {
  const [form, onChange] = useState<RunForm>(() => (initial ? runForm(initial) : EMPTY_FORM));
  const { t } = useTranslation();
  const [attempted, setAttempted] = useState(false);
  const [ticked, setTicked] = useState<ReadonlyMap<number, BuiltInput>>(new Map());
  const quantityErrorId = useId();
  const costErrorId = useId();
  const picked = [...ticked.values()];
  const replaced = sum(picked.map((offer) => offer.replaced));
  const builtCost = builtCostOf(initial) + sum(picked.map((offer) => offer.cost));
  const typed = unmaskNumber(form.materialCost);
  const otherCost = typed === undefined ? undefined : Math.max(0, Math.round(typed - replaced));
  const offers = [
    ...builtInputs.map((offer) => ticked.get(offer.typeID) ?? offer),
    ...picked.filter((offer) => !builtInputs.some((o) => o.typeID === offer.typeID)),
  ];
  const input: ProductionRunInput = {
    quantity: unmaskNumber(form.quantity) ?? 0,
    materialCost: (otherCost ?? 0) + builtCost,
    jobFee: unmaskNumber(form.jobFee) ?? 0,
  };
  const { materialCost, jobFee } = input;
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(runForm(initial));
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  const errors = attempted ? validateProductionRunInput(input) : {};
  const materialLabel = t(builtCost > 0 ? 'industry.otherMaterialCost' : 'industry.materialCost');

  function submit() {
    setAttempted(true);
    const found = validateProductionRunInput(input);
    if (found.quantity || found.cost) return;
    const usedRuns = picked.flatMap((offer) => offer.usedRuns);
    onSubmit(usedRuns.length > 0 ? { ...input, usedRuns } : input);
  }

  function toggleBuilt(offer: BuiltInput, use: boolean) {
    const next = new Map(ticked);
    if (use) next.set(offer.typeID, offer);
    else next.delete(offer.typeID);
    setTicked(next);
  }

  return (
    <form
      id={formId}
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      {hint && <p className="text-[0.6875rem] text-text-dim">{hint}</p>}
      {offers.length > 0 && (
        <fieldset className="space-y-1">
          <legend className={eyebrowClassName}>{t('industry.builtInputs')}</legend>
          {offers.map((offer) => (
            <label
              key={offer.typeID}
              className={cx(tappableRowClassName, 'flex cursor-pointer items-center gap-2 text-xs')}
            >
              <Checkbox
                checked={ticked.has(offer.typeID)}
                onChange={(event) => toggleBuilt(offer, event.target.checked)}
              />
              <span className="min-w-0 flex-1">
                {formatCount(offer.quantity)} × {offer.name}
              </span>
              <span className="tabular-nums text-text-dim">{formatIsk(offer.cost)}</span>
            </label>
          ))}
        </fieldset>
      )}
      <div className="grid grid-cols-3 gap-3">
        <Fields variant="stacked">
          <Field label={t('industry.quantity')}>
            <SourcingInput
              value={unmaskNumber(form.quantity)}
              label={t('industry.quantity')}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.quantity}
              describedBy={errors.quantity ? quantityErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({ ...form, quantity: value === undefined ? '' : String(value) })
              }
            />
            {errors.quantity && (
              <FieldError id={quantityErrorId}>
                {t('industry.productionRunQuantityError')}
              </FieldError>
            )}
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={materialLabel}>
            <SourcingInput
              value={otherCost}
              label={materialLabel}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.cost}
              describedBy={errors.cost ? costErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({
                  ...form,
                  materialCost: value === undefined ? '' : String(value + replaced),
                })
              }
            />
          </Field>
        </Fields>
        <Fields variant="stacked">
          <Field label={t('industry.jobFee')}>
            <SourcingInput
              value={unmaskNumber(form.jobFee)}
              label={t('industry.jobFee')}
              inputMode="numeric"
              widthClassName="w-full"
              invalid={errors.cost}
              describedBy={errors.cost ? costErrorId : undefined}
              parse={(raw) => unmaskNumber(raw)}
              onCommit={(value) =>
                onChange({ ...form, jobFee: value === undefined ? '' : String(value) })
              }
            />
          </Field>
        </Fields>
      </div>
      {errors.cost && (
        <FieldError id={costErrorId}>{t('industry.productionRunCostError')}</FieldError>
      )}
      {builtCost > 0 && (
        <div className="flex items-center justify-between gap-2 px-2.5 text-[0.6875rem] text-text-dim">
          <span>{t('industry.builtCost')}</span>
          <span className="tabular-nums">{formatIsk(builtCost)}</span>
        </div>
      )}
      <div className="flex items-center justify-between gap-2 rounded-xs border border-line px-2.5 py-1.5 text-[0.6875rem]">
        <span className="font-semibold tracking-widest text-text-dim uppercase">
          {t('industry.totalCost')}
        </span>
        <span className="font-medium tabular-nums text-text">
          {formatIsk(materialCost + jobFee)}
        </span>
      </div>
      {submitLabel && (
        <Button variant="primary" onClick={submit} className="w-full justify-center">
          {submitLabel}
        </Button>
      )}
    </form>
  );
}
