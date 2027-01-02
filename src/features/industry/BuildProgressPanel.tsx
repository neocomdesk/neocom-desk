import { cx } from '@/lib/cx';
import { useCallback, useId, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Button, TextInput, Toast } from '@/components/ui';
import { CollapsiblePanel } from '@/components/ui/CollapsiblePanel';
import { db, type BuildPlanRecord } from '@/db';
import {
  jobProgress,
  materialsUsed,
  planNextRuns,
  splitStock,
  spreadRuns,
  totalMaterials,
  withoutOwned,
} from '@/engine/industry/jobRecords';
import { multibuyText } from '@/engine/market/haulingPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useTicker } from '@/lib/ticker';
import { MINUTE_MS } from '@/lib/age';
import { patchBuildPlans } from './buildPlanStore';
import { loadBlueprintCatalog } from './blueprintCatalog';
import { JobCostPricer } from './JobCostPricer';
import { jobCostKey, type JobCost } from './jobCost';
import { isLiveJob, listRecordId } from './jobRecording';
import { clearProgress, saveShoppingList } from './jobTracking';
import { useJobRecords } from './useJobRecords';
import { LogJobsDialog, type JobToLog } from './LogJobsDialog';

export interface GroupStock {
  id: string;
  ownedStock?: Record<number, number>;
}

const NEXT = 1;
const WHOLE = 2;

const atMarket = (plan: BuildPlanRecord): BuildPlanRecord => ({
  ...plan,
  materialSourcing: withoutOwned(plan.materialSourcing),
});

const wholeNumber = (raw: string): number => {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : 0;
};

export function PlanProgressPanel({
  plan,
  group,
}: {
  plan: BuildPlanRecord;
  group: GroupStock | null;
}) {
  const shared = group && Object.keys(group.ownedStock ?? {}).length > 0 ? group : null;
  const members = useLiveQuery(
    () => db.buildPlans.filter((other) => other.buildGroupId === shared?.id).toArray(),
    [shared?.id]
  );
  if (!shared || !members?.some((member) => member.id === plan.id)) {
    return <BuildProgressPanel plans={[plan]} />;
  }
  return <BuildProgressPanel plans={members} group={shared} only={plan.id} />;
}

export function BuildProgressPanel({
  plans,
  group,
  only,
}: {
  plans: readonly BuildPlanRecord[];
  group?: GroupStock;
  only?: string;
}) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const catalog = useAsyncLoad(loadBlueprintCatalog).data;
  const records = useJobRecords(plans.map((plan) => plan.id));
  const runs = useLiveQuery(() => db.productionRuns.toArray(), []);
  const [saving, setSaving] = useState<readonly JobToLog[] | null>(null);
  const [opened, setOpened] = useState<boolean | null>(null);
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map());
  const [budget, setBudget] = useState('');
  const [costs, setCosts] = useState<ReadonlyMap<string, JobCost>>(new Map());
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const hintId = useId();

  const ordered = useMemo(() => [...plans].sort((a, b) => a.id.localeCompare(b.id)), [plans]);
  const rows = useMemo(() => {
    const states = ordered.map((plan) => {
      const jobs = (records ?? []).filter((r) => isLiveJob(r) && r.buildPlanId === plan.id);
      const list = (records ?? []).find((r) => r.id === listRecordId(plan.id) && !r.cleared);
      return { plan, jobs, progress: jobProgress(plan.runs, jobs, now), list };
    });
    const spread =
      budget === ''
        ? undefined
        : spreadRuns(
            wholeNumber(budget),
            states.map((row) => ({ id: row.plan.id, left: row.progress.left }))
          );
    return states.map((row) => {
      const own = typed.get(row.plan.id);
      const next =
        own === undefined
          ? (spread?.get(row.plan.id) ?? row.progress.left)
          : Math.min(wholeNumber(own), row.progress.left);
      return { ...row, next };
    });
  }, [ordered, records, typed, budget, now]);

  const requests = useMemo(
    () =>
      rows.flatMap(({ plan, next }) => [
        ...(next > 0 ? [{ jobId: NEXT, runs: next, plan: atMarket(plan) }] : []),
        ...(group ? [{ jobId: WHOLE, runs: plan.runs, plan: atMarket(plan) }] : []),
      ]),
    [rows, group]
  );
  const onPriced = useCallback(
    (priced: ReadonlyMap<string, JobCost>) => setCosts((prev) => new Map([...prev, ...priced])),
    []
  );

  const visible = only === undefined ? rows : rows.filter((row) => row.plan.id === only);
  const used = materialsUsed(rows.flatMap((row) => row.jobs));
  const have = new Map<number, number>(
    group
      ? Object.entries(group.ownedStock ?? {}).map(([id, quantity]) => [Number(id), quantity])
      : Object.entries(ordered[0]?.materialSourcing ?? {}).map(([id, entry]) => [
          Number(id),
          entry.ownedQuantity ?? 0,
        ])
  );
  const linesFor = (jobId: number, plan: BuildPlanRecord, runs: number) =>
    runs > 0 ? costs.get(jobCostKey({ jobId, plan, runs }))?.materials : [];

  const pricing = rows.some((row) => linesFor(NEXT, row.plan, row.next) === undefined);
  const { taken, buys } = planNextRuns(
    have,
    used,
    rows.map((row) => ({ id: row.plan.id, lines: linesFor(NEXT, row.plan, row.next) ?? [] }))
  );
  const toBuy = totalMaterials(visible.map((row) => buys.get(row.plan.id)!));
  const total = [...toBuy.values()].reduce((sum, l) => sum + l.quantity * (l.unitPrice ?? 0), 0);
  const nameOf = (typeID: number) => catalog?.typesById[String(typeID)]?.name ?? `#${typeID}`;
  const nextRuns = visible.reduce((sum, row) => sum + row.next, 0);

  async function copyList() {
    try {
      await writeToClipboard(
        multibuyText(
          [...toBuy].map(([typeID, { quantity }]) => ({ name: nameOf(typeID), quantity }))
        )
      );
    } catch {
      setToast({ message: t('industry.progress.copyFailed') });
      return;
    }
    await saveShoppingList(
      visible.map((row) => ({ plan: row.plan, runs: row.next, materials: buys.get(row.plan.id)! })),
      group?.id
    );
    setToast({ message: t('industry.progress.copied') });
  }

  const wholePriced = rows.every(({ plan }) => (linesFor(WHOLE, plan, plan.runs)?.length ?? 0) > 0);

  async function shareStock() {
    const whole = rows.map(({ plan }) => ({
      plan,
      lines: linesFor(WHOLE, plan, plan.runs) ?? [],
    }));
    const shares = splitStock(
      have,
      rows.map((row, i) => ({
        id: row.plan.id,
        used: materialsUsed(row.jobs),
        need:
          row.progress.left === 0
            ? new Map<number, number>()
            : new Map(whole[i]!.lines.map((l) => [l.typeID, l.quantity])),
      }))
    );
    const planIds = whole.map(({ plan }) => plan.id);
    const before = new Map(whole.map(({ plan }) => [plan.id, plan.materialSourcing]));
    await patchBuildPlans(planIds, (plan) => {
      const sourcing = { ...plan.materialSourcing };
      for (const typeID of have.keys()) {
        sourcing[typeID] = {
          ...sourcing[typeID],
          ownedQuantity: shares.get(plan.id)!.get(typeID) ?? 0,
        };
      }
      return { materialSourcing: sourcing };
    });
    setToast({
      message: t('industry.progress.shared', { count: whole.length }),
      onUndo: () =>
        void patchBuildPlans(planIds, (plan) => ({ materialSourcing: before.get(plan.id) })),
    });
  }

  async function reset() {
    const shown = new Set(visible.map((row) => row.plan.id));
    const undo = await clearProgress(
      visible.map((row) => row.plan),
      (records ?? []).filter((r) => !r.cleared && shown.has(r.buildPlanId)),
      have,
      group?.id
    );
    setToast({ message: t('industry.progress.wasReset'), onUndo: () => void undo() });
  }

  const logged = new Set(runs?.map((run) => run.sourceJobId));
  const finished: JobToLog[] = runs
    ? visible.flatMap((row) =>
        row.jobs.flatMap((r) =>
          r.endsAt <= now &&
          r.jobId !== undefined &&
          r.blueprintTypeID !== undefined &&
          r.pilotId !== undefined &&
          !logged.has(r.jobId)
            ? [
                {
                  job_id: r.jobId,
                  runs: r.runs,
                  cost: r.fee,
                  characterId: r.pilotId,
                  blueprint_type_id: r.blueprintTypeID,
                  product_type_id: r.productTypeID,
                },
              ]
            : []
        )
      )
    : [];

  if (visible.length === 0) return null;
  const sum = (pick: (p: ReturnType<typeof jobProgress>) => number) =>
    visible.reduce((count, row) => count + pick(row.progress), 0);
  const summary = t('industry.progress.summary', {
    total: formatCount(visible.reduce((count, row) => count + row.plan.runs, 0)),
    done: formatCount(sum((p) => p.done)),
    running: formatCount(sum((p) => p.running)),
    left: formatCount(sum((p) => p.left)),
  });
  const started = (records ?? []).some(
    (r) => !r.cleared && visible.some((row) => row.plan.id === r.buildPlanId)
  );
  const expanded = opened ?? started;
  const saved = visible.some((row) => row.list && !row.list.applied);

  return (
    <CollapsiblePanel
      title={t('industry.progress.title')}
      meta={<span className="hidden text-xs tabular-nums sm:inline">{summary}</span>}
      expanded={expanded}
      onToggle={() => setOpened(!expanded)}
      labels={{ show: t('industry.progress.show'), hide: t('industry.progress.hide') }}
    >
      {catalog && <JobCostPricer jobs={requests} catalog={catalog} onPriced={onPriced} />}
      <div className="space-y-3 text-xs">
        {visible.length > 1 && (
          <label className="flex flex-wrap items-center gap-2 text-text">
            {t('industry.progress.nextTotal')}
            <TextInput
              size="sm"
              className="w-16"
              inputMode="numeric"
              aria-label={t('industry.progress.nextTotal')}
              value={budget}
              placeholder={String(rows.reduce((count, row) => count + row.progress.left, 0))}
              onChange={(event) => {
                setBudget(event.target.value);
                setTyped(new Map());
              }}
            />
          </label>
        )}
        <ul className="divide-y divide-line">
          {visible.map(({ plan, progress, next }) => (
            <li key={plan.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
              <span className="min-w-40 flex-1 font-medium text-text">{plan.name}</span>
              <span
                className={cx('tabular-nums text-text-dim', visible.length === 1 && 'sm:sr-only')}
              >
                {t('industry.progress.summary', {
                  total: formatCount(plan.runs),
                  done: formatCount(progress.done),
                  running: formatCount(progress.running),
                  left: formatCount(progress.left),
                })}
              </span>
              {(taken.get(plan.id)?.size ?? 0) > 0 && (
                <span className="order-last w-full tabular-nums text-success">
                  {t('industry.progress.fromStock', {
                    list: [...taken.get(plan.id)!]
                      .map(([typeID, quantity]) => `${nameOf(typeID)} ${formatCount(quantity)}`)
                      .join(' · '),
                  })}
                </span>
              )}
              {progress.left > 0 && (
                <label className="flex items-center gap-1.5">
                  {t('industry.progress.nextRuns')}
                  <TextInput
                    size="sm"
                    className="w-16"
                    inputMode="numeric"
                    aria-label={t('industry.progress.nextRunsFor', { name: plan.name })}
                    value={typed.get(plan.id) ?? String(next)}
                    onChange={(event) =>
                      setTyped((prev) => new Map(prev).set(plan.id, event.target.value))
                    }
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
        {nextRuns > 0 && (
          <div className="space-y-2">
            <p className="text-text">
              {pricing
                ? t('common.loading')
                : toBuy.size === 0
                  ? t('industry.progress.nothingToBuy')
                  : t('industry.progress.toBuy', { count: toBuy.size, isk: formatIsk(total) })}
            </p>
            {!pricing && toBuy.size > 0 && (
              <ul className="grid max-h-40 gap-x-6 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
                {[...toBuy].map(([typeID, { quantity }]) => (
                  <li key={typeID} className="flex justify-between gap-2">
                    <span className="truncate text-text-dim">{nameOf(typeID)}</span>
                    <span className="tabular-nums">{formatCount(quantity)}</span>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                aria-describedby={hintId}
                aria-disabled={pricing || undefined}
                onClick={() => {
                  if (!pricing) void copyList();
                }}
              >
                {t('industry.progress.copy')}
              </Button>
              <span id={hintId} className="text-text-dim">
                {saved ? t('industry.progress.listSaved') : t('industry.progress.copyHint')}
              </span>
            </div>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {finished.length > 0 && (
            <Button size="sm" onClick={() => setSaving(finished)}>
              {t('industry.logAllJobs', { count: finished.length })}
            </Button>
          )}
          {only === undefined && group && Object.keys(group.ownedStock ?? {}).length > 0 && (
            <Button
              size="sm"
              aria-disabled={!wholePriced || undefined}
              onClick={() => {
                if (wholePriced) void shareStock();
              }}
            >
              {t('industry.progress.share')}
            </Button>
          )}
          {started && (
            <Button size="sm" variant="ghost" onClick={() => void reset()}>
              {t('industry.progress.reset')}
            </Button>
          )}
        </div>
      </div>
      {saving && (
        <LogJobsDialog
          jobs={saving}
          onClose={() => setSaving(null)}
          onLogged={(count) => {
            setSaving(null);
            setToast({ message: t('industry.jobsLogged', { count }) });
          }}
        />
      )}
      {toast && (
        <Toast
          message={toast.message}
          instance={toast}
          undo={
            toast.onUndo ? { label: t('industry.historyUndo'), onUndo: toast.onUndo } : undefined
          }
          onClose={() => setToast(null)}
        />
      )}
    </CollapsiblePanel>
  );
}
