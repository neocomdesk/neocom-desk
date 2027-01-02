import { useCallback, useId, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { InlineError } from '@/components/ui/InlineError';
import { Spinner } from '@/components/ui/Spinner';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import { cx } from '@/lib/cx';
import { db, type BuildPlanRecord } from '@/db';
import { formatIsk } from '@/lib/isk';
import { unmaskNumber } from '@/lib/numberMask';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { scheduleSync } from '@/sync';
import { loadBlueprintCatalog } from './blueprintCatalog';
import { JobCostPricer } from './JobCostPricer';
import { jobCostKey, type JobCost, type JobToPrice } from './jobCost';
import { jobRunRecord } from './jobRunLog';
import { jobRecordId, plansForProduction, recordedCost } from './jobRecording';
import { createBuildPlanForJob } from './logProductionFromJob';
import { SourcingInput } from './SourcingInput';

export interface JobToLog {
  job_id: number;
  runs: number;
  cost?: number;
  characterId: number;
  blueprint_type_id: number;
  product_type_id?: number;
}

interface Edit {
  skipped?: boolean;
  planId?: string;
  materialCost?: number;
  jobFee?: number;
}

async function moveJobRecords(
  rows: readonly { job: JobToLog; plan?: BuildPlanRecord }[]
): Promise<void> {
  const at = Date.now();
  for (const { job, plan } of rows) {
    const record = await db.jobRecords.get(jobRecordId(job.job_id));
    if (!record || !plan || record.buildPlanId === plan.id) continue;
    await db.jobRecords.put({
      ...record,
      buildPlanId: plan.id,
      updatedAt: at,
    });
    scheduleSync(record.characterId, { collections: ['jobRecords'] });
  }
}

const AMOUNT_COLUMNS = 'grid grid-cols-3 gap-2 sm:w-96';

function runRecordsFor(
  rows: readonly {
    job: JobToLog;
    plan?: BuildPlanRecord;
    entry?: { blueprint: { products: readonly { quantity: number }[] } };
    materialCost: number;
    jobFee: number;
  }[]
) {
  const now = Date.now();
  return rows.map(({ job, plan, entry, materialCost, jobFee }) =>
    jobRunRecord(
      { ...job, product_type_id: job.product_type_id! },
      plan!,
      entry!.blueprint.products[0]?.quantity ?? 0,
      { materialCost, jobFee },
      now,
      crypto.randomUUID()
    )
  );
}

export function LogJobsDialog({
  jobs,
  onLogged,
  onClose,
}: {
  jobs: readonly JobToLog[];
  onLogged: (count: number) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const formId = useId();
  const plans = useLiveQuery(() => db.buildPlans.toArray(), []);
  const catalog = useAsyncLoad(loadBlueprintCatalog);
  const records = useLiveQuery(() => db.jobRecords.toArray(), []);
  const [edits, setEdits] = useState<ReadonlyMap<number, Edit>>(new Map());
  const [costs, setCosts] = useState<ReadonlyMap<string, JobCost>>(new Map());
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const edit = (jobId: number, change: Edit) =>
    setEdits((prev) => new Map(prev).set(jobId, { ...prev.get(jobId), ...change }));
  const onPriced = useCallback(
    (priced: ReadonlyMap<string, JobCost>) => setCosts((prev) => new Map([...prev, ...priced])),
    []
  );

  const choices = useMemo(
    () =>
      jobs.map((job) => {
        const recordedPlan = records?.find((r) => r.id === jobRecordId(job.job_id))?.buildPlanId;
        const matches = plansForProduction(job, plans ?? [], records).sort(
          (a, b) => Number(b.id === recordedPlan) - Number(a.id === recordedPlan)
        );
        return { job, matches };
      }),
    [jobs, plans, records]
  );
  const planIds = jobs.map((job) => edits.get(job.job_id)?.planId ?? '').join(',');

  const toPrice = useMemo(() => {
    const chosen = planIds.split(',');
    return choices.flatMap(({ job, matches }, i): JobToPrice[] => {
      const plan = matches.find((m) => m.id === chosen[i]) ?? matches[0];
      return plan ? [{ jobId: job.job_id, runs: job.runs, plan }] : [];
    });
  }, [choices, planIds]);

  const rows = choices.map(({ job, matches }) => {
    const change = edits.get(job.job_id);
    const plan = matches.find((m) => m.id === change?.planId) ?? matches[0];
    const entry = catalog.data?.byBlueprintTypeID.get(job.blueprint_type_id);
    const priced = plan && costs.get(jobCostKey({ jobId: job.job_id, plan, runs: job.runs }));
    const record = records?.find((r) => r.id === jobRecordId(job.job_id));
    const recorded = record && record.buildPlanId === plan?.id ? recordedCost(record) : undefined;
    const materialCost = change?.materialCost ?? recorded ?? priced?.materialCost ?? 0;
    const jobFee = change?.jobFee ?? job.cost ?? 0;
    const pricing =
      plan !== undefined && change?.materialCost === undefined && recorded === undefined && !priced;
    const loggable =
      plan !== undefined &&
      entry !== undefined &&
      job.product_type_id !== undefined &&
      !pricing &&
      (materialCost > 0 || jobFee > 0);
    return {
      job,
      matches,
      plan,
      entry,
      materialCost,
      jobFee,
      pricing,
      loggable,
      checked: !change?.skipped,
    };
  });
  const ticked = rows.filter((row) => row.checked && row.loggable);
  const waiting = rows.some((row) => row.checked && row.pricing);

  async function save() {
    if (ticked.length === 0 || waiting || saving) return;
    setSaving(true);
    setFailed(false);
    const records = runRecordsFor(ticked);
    try {
      await db.productionRuns.bulkAdd(records);
    } catch {
      setSaving(false);
      setFailed(true);
      return;
    }
    for (const characterId of new Set(records.map((r) => r.characterId))) {
      scheduleSync(characterId, { collections: ['productionRuns'] });
    }
    await moveJobRecords(ticked).catch(() => undefined);
    onLogged(records.length);
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={t('industry.logJobsTitle')}
      placement="medium"
      dirty={edits.size > 0}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="primary"
            type="submit"
            form={formId}
            loading={saving}
            aria-disabled={ticked.length === 0 || waiting || undefined}
          >
            {t('industry.logJobs', { count: ticked.length })}
          </Button>
        </DialogFooter>
      }
    >
      {catalog.data && <JobCostPricer jobs={toPrice} catalog={catalog.data} onPriced={onPriced} />}
      {!plans || !catalog.data ? (
        <Spinner block="panel" label={t('common.loading')} />
      ) : (
        <form
          id={formId}
          noValidate
          className="text-xs"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <p className="text-text-dim">{t('industry.logJobsHint')}</p>
          <div className="mt-2 flex flex-col gap-2 border-b border-line py-1 text-text-dim sm:flex-row sm:items-center sm:gap-4">
            <div className="flex flex-1 items-center gap-2">
              <label className={cx('flex items-center justify-center', tappableRowClassName)}>
                <Checkbox
                  checked={rows.filter((row) => row.plan).every((row) => row.checked)}
                  aria-label={t('industry.logJobsAll')}
                  onChange={(event) => {
                    for (const row of rows)
                      edit(row.job.job_id, { skipped: !event.target.checked });
                  }}
                />
              </label>
              <span>{t('industry.logJobsPlanHeading')}</span>
            </div>
            <div className={AMOUNT_COLUMNS} aria-hidden>
              <span>{t('industry.materialCost')}</span>
              <span>{t('industry.logJobsFeeHeading')}</span>
              <span className="text-right">{t('industry.progress.total')}</span>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {rows.map(({ job, matches, plan, entry, materialCost, jobFee, pricing, checked }) => (
              <JobRowFields
                key={job.job_id}
                job={job}
                name={entry?.productName ?? `#${job.blueprint_type_id}`}
                matches={matches}
                plan={plan}
                materialCost={materialCost}
                jobFee={jobFee}
                pricing={pricing}
                checked={checked}
                onEdit={(change) => edit(job.job_id, change)}
              />
            ))}
          </ul>
          {failed && <InlineError>{t('industry.productionRunSaveError')}</InlineError>}
        </form>
      )}
    </Modal>
  );
}

function JobRowFields({
  job,
  name,
  matches,
  plan,
  materialCost,
  jobFee,
  pricing,
  checked,
  onEdit,
}: {
  job: JobToLog;
  name: string;
  matches: readonly BuildPlanRecord[];
  plan: BuildPlanRecord | undefined;
  materialCost: number;
  jobFee: number;
  pricing: boolean;
  checked: boolean;
  onEdit: (change: Edit) => void;
}) {
  const { t } = useTranslation();
  const [creating, setCreating] = useState(false);
  const [createFailed, setCreateFailed] = useState(false);
  const label = t('industry.logJobsRowLabel', { name, count: job.runs });

  async function create() {
    setCreating(true);
    setCreateFailed(false);
    const planId = await createBuildPlanForJob(job.characterId, job).catch(() => null);
    setCreating(false);
    if (planId) onEdit({ planId });
    else setCreateFailed(true);
  }

  const money = (field: 'materialCost' | 'jobFee', value: number) => (
    <SourcingInput
      value={Math.round(value)}
      label={`${t(`industry.${field}`)}: ${label}`}
      inputMode="numeric"
      widthClassName="w-full"
      parse={(raw) => unmaskNumber(raw)}
      onCommit={(next) => onEdit({ [field]: next })}
    />
  );

  return (
    <li className="flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:gap-4">
      <div className="flex min-w-48 flex-1 items-start gap-2">
        <label className={cx('flex items-start justify-center', tappableRowClassName)}>
          <Checkbox
            checked={checked && plan !== undefined}
            disabled={plan === undefined}
            aria-label={label}
            onChange={(event) => onEdit({ skipped: !event.target.checked })}
          />
        </label>
        <div className="min-w-0">
          <p className="font-medium text-text">{label}</p>
          {matches.length > 1 ? (
            <Select value={plan?.id} onValueChange={(planId) => onEdit({ planId })}>
              <SelectTrigger size="sm" aria-label={t('industry.logJobsPlanLabel', { name: label })}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {matches.map((match) => (
                  <SelectItem key={match.id} value={match.id}>
                    {match.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : plan ? (
            <p className="text-text-dim">{plan.name}</p>
          ) : (
            <>
              <p className="text-text-dim">{t('industry.progress.noPlan')}</p>
              <Button size="sm" loading={creating} onClick={() => void create()}>
                {t('industry.jobsLogProductionCreatePlan')}
              </Button>
            </>
          )}
          {createFailed && (
            <p role="alert" className="text-danger">
              {t('industry.jobsLogProductionCreateFailed')}
            </p>
          )}
        </div>
      </div>
      {plan &&
        (pricing ? (
          <Spinner size="sm" showLabel label={t('common.loading')} />
        ) : (
          <div className={AMOUNT_COLUMNS}>
            {money('materialCost', materialCost)}
            {money('jobFee', jobFee)}
            <span className="self-center text-right font-medium tabular-nums">
              {formatIsk(materialCost + jobFee)}
            </span>
          </div>
        ))}
    </li>
  );
}
