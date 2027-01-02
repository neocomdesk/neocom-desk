import { useId, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  Button,
  DataTable,
  LoadFailedState,
  EmptyState,
  Field,
  Fields,
  IskAmount,
  IskInput,
  LiveStatus,
  Modal,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  TextInput,
  type DataTableColumn,
} from '@/components/ui';
import {
  planReactionMix,
  REACTION_MIX_MAX_DAYS,
  type ReactionJob,
  type ReactionMix,
} from '@/engine/industry/reactionMix';
import { DEFAULT_SALES_SHARE_PCT, SALES_SHARE_PCTS } from '@/engine/industry/iskPerDay';
import { multibuyText } from '@/engine/market/haulingPlan';
import { DialogFooter } from '@/components/ui/DialogFooter';
import { TableScroll } from '@/components/ui/TableScroll';
import type { SkillLevels } from '@/engine/industry/types';
import { sum } from '@/engine/math';
import type { CharacterBlueprint } from '@/esi/endpoints';
import { writeToClipboard } from '@/lib/clipboard';
import { DAY_MS } from '@/lib/age';
import { cx } from '@/lib/cx';
import { formatDuration } from '@/lib/duration';
import { parseIskAmount } from '@/lib/isk';
import { iskToneClass } from '@/features/character/format';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { nameForType, type BlueprintCatalog } from '../blueprintCatalog';
import type { ActivityFacilityDefaults } from '../facilityDefaults';
import type { OpportunityRow } from '../opportunities';
import { reactionMixDataKey } from './loadReactionMixData';
import { reactionFormulas } from './reactionFormulas';
import { useReactionMixData } from './useReactionMixData';

const DEFAULT_DAYS = '7';
const PHONE_CELL = 'max-sm:px-1';

interface JobGroup {
  job: ReactionJob;
  count: number;
}

const groupKey = (job: ReactionJob): string => `${job.formulaKey}:${job.runs}:${job.cappedBy}`;

function groupJobs(jobs: readonly ReactionJob[]): JobGroup[] {
  const groups = new Map<string, JobGroup>();
  for (const job of jobs) {
    const key = groupKey(job);
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { job, count: 1 });
  }
  return [...groups.values()];
}

const wholeNumber = (text: string): number => (/^\d+$/.test(text.trim()) ? Number(text) : 0);

export interface ReactionMixDialogProps {
  onClose: () => void;
  rows: readonly OpportunityRow[];
  pricing: boolean;
  needsRefresh: boolean;
  onRefresh: () => void;
  onStartPlan: (row: OpportunityRow) => void;
  catalog: BlueprintCatalog;
  facilityDefaults: ActivityFacilityDefaults;
  ownedByCharacter: ReadonlyMap<number, readonly CharacterBlueprint[]>;
  characterNames: ReadonlyMap<number, string>;
  accountSkills: ReadonlyMap<number, SkillLevels>;
}

export function ReactionMixDialog({
  onClose,
  rows,
  pricing,
  needsRefresh,
  onRefresh,
  onStartPlan,
  catalog,
  facilityDefaults,
  ownedByCharacter,
  characterNames,
  accountSkills,
}: ReactionMixDialogProps) {
  const { t } = useTranslation();
  const ids = useId();
  const [budgetText, setBudgetText] = useState('');
  const [slotsText, setSlotsText] = useState<string | null>(null);
  const [daysText, setDaysText] = useState(DEFAULT_DAYS);
  const [share, setShare] = useState(String(DEFAULT_SALES_SHARE_PCT));
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);

  const placed = rows.filter((row) => !row.reactionLocation);
  const load = useReactionMixData(reactionMixDataKey(placed), pricing || placed.length === 0);

  const data = load.data;
  const freeTotal = data ? sum([...data.freeSlots.values()]) : 0;
  const slotsValue = slotsText ?? String(freeTotal);
  const budget = parseIskAmount(budgetText) ?? 0;
  const days = Math.min(wholeNumber(daysText), REACTION_MIX_MAX_DAYS);
  const inputs = data
    ? reactionFormulas(placed, {
        facilityDefaults,
        ownedByCharacter,
        runningJobs: data.runningJobs,
        dailyUnits: data.dailyUnits,
        accountSkills,
      })
    : null;
  const mix: ReactionMix | null =
    data && inputs && budget > 0 && days > 0
      ? planReactionMix({
          formulas: inputs.formulas,
          budget,
          slots: wholeNumber(slotsValue),
          days,
          sharePct: Number(share),
          freeSlots: data.freeSlots,
        })
      : null;

  const nameOf = (typeId: number) => nameForType(catalog, typeId);
  const unplacedNames = [
    ...new Set(
      rows.filter((row) => row.reactionLocation).map((row) => row.candidate.characterName)
    ),
  ].join(', ');
  const copyLabel = t(
    copied === 'ok'
      ? 'industry.reactionMix.copied'
      : copied === 'failed'
        ? 'industry.reactionMix.copyFailed'
        : 'industry.reactionMix.copy'
  );
  const showCharacter = new Set(placed.map((row) => row.candidate.characterId)).size > 1;
  const allColumns: DataTableColumn<JobGroup>[] = [
    {
      id: 'reaction',
      header: t('industry.reactionMix.reaction'),
      primary: true,
      stickyStart: true,
      render: ({ job }) => (
        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span>{nameOf(job.productTypeId)}</span>
          {showCharacter && (
            <span className="text-[0.6875rem]">{characterNames.get(job.characterId)}</span>
          )}
        </span>
      ),
    },
    {
      id: 'slots',
      header: t('industry.reactionMix.slotsColumn'),
      align: 'right',
      className: 'tabular-nums',
      render: ({ count }) => count,
    },
    {
      id: 'runs',
      header: t('industry.reactionMix.runsEach'),
      align: 'right',
      className: 'tabular-nums',
      render: ({ job }) => job.runs,
    },
    {
      id: 'time',
      header: t('industry.time'),
      phoneHidden: true,
      align: 'right',
      className: 'tabular-nums',
      render: ({ job }) => formatDuration(job.seconds),
    },
    {
      id: 'spend',
      header: t('industry.reactionMix.spend'),
      align: 'right',
      className: 'tabular-nums',
      render: ({ job, count }) => <IskAmount value={job.cost * count} decimals={0} />,
    },
    {
      id: 'profit',
      header: t('industry.reactionMix.profit'),
      align: 'right',
      className: 'tabular-nums',
      render: ({ job, count }) => (
        <span className={iskToneClass(job.profit)}>
          <IskAmount value={job.profit * count} decimals={0} />
        </span>
      ),
    },
    {
      id: 'limit',
      header: t('industry.reactionMix.limit'),
      render: ({ job }) =>
        job.cappedBy ? (
          <span className="text-warning">{t(`industry.reactionMix.cappedBy.${job.cappedBy}`)}</span>
        ) : (
          <span className="text-text-dim">–</span>
        ),
    },
  ];
  const columns = allColumns.map((column) => ({
    ...column,
    className: cx(column.className, PHONE_CELL),
    headerClassName: PHONE_CELL,
  }));

  const body = () => {
    if (needsRefresh) {
      return (
        <EmptyState
          title={t('industry.reactionMix.needsPrices')}
          action={<Button onClick={onRefresh}>{t('industry.opportunitiesRefresh')}</Button>}
        />
      );
    }
    if (pricing) return <Spinner block="panel" label={t('common.loading')} />;
    if (rows.length === 0) return <EmptyState title={t('industry.reactionMix.noFormulas')} />;
    if (placed.length === 0) {
      return (
        <EmptyState
          title={t('industry.reactionMix.noLocation')}
          hint={t('industry.reactionMix.noLocationHint')}
          action={
            <Button variant="primary" onClick={() => onStartPlan(rows[0])}>
              {t('industry.reactionMix.planToSetLocation')}
            </Button>
          }
        />
      );
    }
    if (load.status === 'failed') return <LoadFailedState onRetry={load.retry} />;
    if (!data || !inputs) return <Spinner block="panel" label={t('common.loading')} />;

    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <Fields variant="stacked">
              <Field label={t('industry.reactionMix.budget')} htmlFor={`${ids}-budget`}>
                <IskInput
                  id={`${ids}-budget`}
                  size="sm"
                  value={budgetText}
                  onChange={setBudgetText}
                />
              </Field>
            </Fields>
          </div>
          <Fields variant="stacked">
            <Field
              label={t('industry.reactionMix.slots', { free: freeTotal })}
              htmlFor={`${ids}-slots`}
            >
              <TextInput
                id={`${ids}-slots`}
                size="sm"
                className="w-full"
                inputMode="numeric"
                value={slotsValue}
                onChange={(e) => setSlotsText(e.target.value)}
              />
            </Field>
          </Fields>
          <Fields variant="stacked">
            <Field
              label={t('industry.reactionMix.days', { max: REACTION_MIX_MAX_DAYS })}
              htmlFor={`${ids}-days`}
            >
              <TextInput
                id={`${ids}-days`}
                size="sm"
                className="w-full"
                inputMode="numeric"
                value={daysText}
                onChange={(e) => setDaysText(e.target.value)}
              />
            </Field>
          </Fields>
        </div>

        <div className="-mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
          <Trans
            t={t}
            i18nKey="industry.reactionMix.share"
            components={{
              share: (
                <Select value={share} onValueChange={setShare}>
                  <SelectTrigger size="sm" aria-label={t('industry.reactionMix.shareLabel')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SALES_SHARE_PCTS.map((pct) => (
                      <SelectItem key={pct} value={String(pct)}>
                        {pct}%
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ),
            }}
          />
        </div>

        {data.unreadable.length > 0 && (
          <p className="text-xs text-warning">
            {t('industry.reactionMix.unreadable', {
              names: data.unreadable.map((id) => characterNames.get(id)).join(', '),
            })}
          </p>
        )}
        {unplacedNames !== '' && (
          <p className="text-xs text-warning">
            {t('industry.reactionMix.unplaced', { names: unplacedNames })}
          </p>
        )}
        {inputs.unskilled > 0 && (
          <p className="text-xs text-text-dim">
            {t('industry.reactionMix.unskilled', { count: inputs.unskilled })}
          </p>
        )}
        {inputs.unpriced > 0 && (
          <p className="text-xs text-text-dim">
            {t('industry.reactionMix.unpriced', { count: inputs.unpriced })}
          </p>
        )}

        {freeTotal === 0 && data.freeSlots.size > 0 ? (
          <EmptyState title={t('industry.reactionMix.noFreeSlots')} />
        ) : !mix ? (
          <p className="text-xs text-text-dim">
            {t(budget > 0 ? 'industry.reactionMix.enterDays' : 'industry.reactionMix.enterBudget')}
          </p>
        ) : mix.jobs.length === 0 ? (
          <EmptyState title={t('industry.reactionMix.nothingFits')} />
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <p className="text-base font-semibold tabular-nums">
                <Trans
                  t={t}
                  i18nKey="industry.reactionMix.result"
                  count={Math.ceil(mix.seconds / (DAY_MS / 1000))}
                  components={{
                    spend: <IskAmount value={mix.spend} decimals={0} />,
                    profit: (
                      <span className={iskToneClass(mix.profit)}>
                        <IskAmount value={mix.profit} decimals={0} />
                      </span>
                    ),
                  }}
                />
              </p>
              <p className="text-xs text-text-dim">
                {t('industry.reactionMix.uses', { used: mix.jobs.length, count: mix.slots })}
                {mix.idle && ` ${t(`industry.reactionMix.idle.${mix.idle}`)}`}
              </p>
            </div>
            <TableScroll>
              <DataTable
                label={t('industry.reactionMix.title')}
                columns={columns}
                rows={groupJobs(mix.jobs)}
                rowKey={({ job }) => groupKey(job)}
                density="compact"
                responsive="table"
              />
            </TableScroll>
            <p className="text-xs text-text-dim">{t('industry.reactionMix.buysAll')}</p>
          </>
        )}
      </div>
    );
  };

  const canCopy = mix !== null && mix.jobs.length > 0;
  return (
    <Modal
      open
      onClose={onClose}
      title={t('industry.reactionMix.title')}
      placement="medium"
      footer={
        canCopy ? (
          <DialogFooter>
            <LiveStatus>{copied && copyLabel}</LiveStatus>
            <Button
              variant="primary"
              onClick={() =>
                void writeToClipboard(
                  multibuyText(
                    mix.materials.map((m) => ({ name: nameOf(m.typeId), quantity: m.quantity }))
                  )
                ).then(
                  () => flash('ok'),
                  () => flash('failed')
                )
              }
            >
              {copyLabel}
            </Button>
          </DialogFooter>
        ) : undefined
      }
    >
      {body()}
    </Modal>
  );
}
