import { cx } from '@/lib/cx';
import { useCallback, useId, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useTranslation } from 'react-i18next';
import { Button, TextInput, Toast } from '@/components/ui';
import { CollapsiblePanel } from '@/components/ui/CollapsiblePanel';
import { db, type BuildPlanRecord, type JobRecord } from '@/db';
import {
  availableAfter,
  groupShares,
  jobProgress,
  materialsUsed,
  shortfall,
  withoutOwned,
  type Quantities,
} from '@/engine/industry/jobRecords';
import { multibuyText } from '@/engine/market/haulingPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { useTicker } from '@/lib/ticker';
import { MINUTE_MS } from '@/lib/age';
import { scheduleSync } from '@/sync';
import { patchBuildPlans } from './buildPlanStore';
import { loadBlueprintCatalog } from './blueprintCatalog';
import { JobCostPricer } from './JobCostPricer';
import { jobCostKey, type JobCost } from './jobCost';
import { listRecordId } from './jobRecording';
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

const quantitiesOf = (lines: JobRecord['materials']): Quantities =>
  new Map(lines.map((line) => [line.typeID, line.quantity]));

async function saveShoppingList(
  lines: readonly { plan: BuildPlanRecord; next: number; materials: JobRecord['materials'] }[],
  have: Quantities,
  toBuy: ReadonlyMap<number, { quantity: number }>,
  groupId: string | undefined
) {
  const at = Date.now();
  await db.jobRecords.bulkPut(
    lines.map((row) => ({
      id: listRecordId(row.plan.id),
      characterId: row.plan.characterId,
      buildPlanId: row.plan.id,
      kind: 'list' as const,
      runs: row.next,
      startedAt: at,
      endsAt: at,
      materials: row.materials.map((material) => ({
        ...material,
        target: (have.get(material.typeID) ?? 0) + (toBuy.get(material.typeID)?.quantity ?? 0),
      })),
      ...(groupId ? { groupId } : {}),
      updatedAt: at,
    }))
  );
  for (const characterId of new Set(lines.map((row) => row.plan.characterId))) {
    scheduleSync(characterId, { collections: ['jobRecords'] });
  }
}

async function clearRecords(records: readonly JobRecord[]) {
  const at = Date.now();
  await db.jobRecords.bulkPut(
    records.map((record) => ({ ...record, cleared: true, updatedAt: at }))
  );
  for (const characterId of new Set(records.map((record) => record.characterId))) {
    scheduleSync(characterId, { collections: ['jobRecords'] });
  }
}

export function BuildProgressPanel({
  plans,
  group,
}: {
  plans: readonly BuildPlanRecord[];
  group?: GroupStock;
}) {
  const { t } = useTranslation();
  const now = useTicker(MINUTE_MS);
  const catalog = useAsyncLoad(loadBlueprintCatalog).data;
  const ids = plans.map((plan) => plan.id).join(',');
  const records = useLiveQuery(
    () => db.jobRecords.where('buildPlanId').anyOf(ids.split(',')).toArray(),
    [ids]
  );
  const runs = useLiveQuery(() => db.productionRuns.toArray(), []);
  const [saving, setSaving] = useState<readonly JobToLog[] | null>(null);
  const [opened, setOpened] = useState<boolean | null>(null);
  const [typed, setTyped] = useState<ReadonlyMap<string, string>>(new Map());
  const [costs, setCosts] = useState<ReadonlyMap<string, JobCost>>(new Map());
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const hintId = useId();

  const ordered = useMemo(() => [...plans].sort((a, b) => a.id.localeCompare(b.id)), [plans]);
  const rows = useMemo(
    () =>
      ordered.map((plan) => {
        const jobs = (records ?? []).filter(
          (r) => r.kind === 'job' && !r.cleared && r.buildPlanId === plan.id
        );
        const progress = jobProgress(plan.runs, jobs, now);
        const wanted = Number(typed.get(plan.id) ?? progress.left);
        const next = Number.isInteger(wanted) ? Math.min(Math.max(wanted, 0), progress.left) : 0;
        const list = (records ?? []).find((r) => r.id === listRecordId(plan.id) && !r.cleared);
        return { plan, jobs, progress, next, list };
      }),
    [ordered, records, typed, now]
  );

  const requests = useMemo(
    () =>
      rows.flatMap(({ plan, next }) => [
        ...(next > 0 ? [{ jobId: NEXT, runs: next, plan: atMarket(plan) }] : []),
        ...(group ? [{ jobId: WHOLE, runs: plan.runs, plan: atMarket(plan) }] : []),
      ]),
    [rows, group]
  );
  const byCharacter = useMemo(
    () =>
      [...new Set(requests.map((r) => r.plan.characterId))].map((characterId) => ({
        characterId,
        jobs: requests.filter((r) => r.plan.characterId === characterId),
      })),
    [requests]
  );
  const onPriced = useCallback(
    (priced: ReadonlyMap<string, JobCost>) =>
      setCosts(
        (prev) => new Map([...prev, ...[...priced].map(([key, cost]) => [key, cost] as const)])
      ),
    []
  );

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

  const needs = rows.map((row) => ({ ...row, lines: linesFor(NEXT, row.plan, row.next) }));
  const pricing = needs.some((row) => row.lines === undefined);
  const taken = groupShares(
    availableAfter(have, used),
    needs.map((row) => ({ id: row.plan.id, need: quantitiesOf(row.lines ?? []) }))
  );
  const buys = needs.map((row) => {
    const prices = new Map(row.lines?.map((line) => [line.typeID, line.unitPrice]));
    const short = shortfall(quantitiesOf(row.lines ?? []), taken.get(row.plan.id)!);
    return {
      ...row,
      materials: [...short].map(([typeID, quantity]) => ({
        typeID,
        quantity,
        unitPrice: prices.get(typeID) ?? null,
      })),
    };
  });
  const toBuy = new Map<number, { quantity: number; unitPrice: number | null }>();
  for (const { materials } of buys) {
    for (const { typeID, quantity, unitPrice } of materials) {
      toBuy.set(typeID, {
        quantity: (toBuy.get(typeID)?.quantity ?? 0) + quantity,
        unitPrice,
      });
    }
  }
  const total = [...toBuy.values()].reduce((sum, l) => sum + l.quantity * (l.unitPrice ?? 0), 0);
  const nameOf = (typeID: number) => catalog?.typesById[String(typeID)]?.name ?? `#${typeID}`;
  const nextRuns = rows.reduce((sum, row) => sum + row.next, 0);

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
    await saveShoppingList(buys, have, toBuy, group?.id);
    setToast({ message: t('industry.progress.copied') });
  }

  const wholePriced = rows.every(({ plan }) => (linesFor(WHOLE, plan, plan.runs)?.length ?? 0) > 0);

  async function shareStock() {
    const whole = rows.map(({ plan }) => ({
      plan,
      lines: linesFor(WHOLE, plan, plan.runs) ?? [],
    }));
    const shares = groupShares(
      have,
      whole.map(({ plan, lines }) => ({ id: plan.id, need: quantitiesOf(lines) }))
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
    await clearRecords(records ?? []);
  }

  const logged = new Set(runs?.map((run) => run.sourceJobId));
  const finished: JobToLog[] = runs
    ? rows.flatMap((row) =>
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

  if (rows.length === 0) return null;
  const sum = (pick: (p: ReturnType<typeof jobProgress>) => number) =>
    rows.reduce((total_, row) => total_ + pick(row.progress), 0);
  const summary = t('industry.progress.summary', {
    total: formatCount(rows.reduce((runs_, row) => runs_ + row.plan.runs, 0)),
    done: formatCount(sum((p) => p.done)),
    running: formatCount(sum((p) => p.running)),
    left: formatCount(sum((p) => p.left)),
  });
  const expanded = opened ?? (records ?? []).some((r) => !r.cleared);
  const saved = rows.some((row) => row.list && !row.list.applied);

  return (
    <CollapsiblePanel
      title={t('industry.progress.title')}
      meta={<span className="text-xs tabular-nums">{summary}</span>}
      expanded={expanded}
      onToggle={() => setOpened(!expanded)}
      labels={{ show: t('industry.progress.show'), hide: t('industry.progress.hide') }}
    >
      {catalog &&
        byCharacter.map(({ characterId, jobs }) => (
          <JobCostPricer
            key={characterId}
            characterId={characterId}
            jobs={jobs}
            catalog={catalog}
            onPriced={onPriced}
          />
        ))}
      <div className="space-y-3 text-xs">
        <ul className="divide-y divide-line">
          {rows.map(({ plan, progress, next }) => (
            <li key={plan.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5">
              <span className="min-w-40 flex-1 font-medium text-text">{plan.name}</span>
              <span className={cx('tabular-nums text-text-dim', rows.length === 1 && 'sr-only')}>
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
                variant="primary"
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
            <Button
              size="sm"
              variant={nextRuns > 0 ? undefined : 'primary'}
              onClick={() => setSaving(finished)}
            >
              {t('industry.logAllJobs', { count: finished.length })}
            </Button>
          )}
          {group && Object.keys(group.ownedStock ?? {}).length > 0 && (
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
          {(records ?? []).some((r) => !r.cleared) && (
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
