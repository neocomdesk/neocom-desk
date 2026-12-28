import { FACILITY_PRESETS } from '@/engine/industry/types';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Checkbox,
  Disclosure,
  InfoTooltip,
  IskAmount,
  IskFigureGroup,
  Modal,
} from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { AppraisalItem } from '@/engine/market/appraisal';
import type { AppraisalSellGroups, SellRoute } from '@/engine/market/appraisalSellGroups';
import type { ItemSales } from '@/engine/market/haulingMarket';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import type { Translate } from '@/lib/translate';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import { AppraisalSellPlanSettings, type SellPlanSettingsValue } from './AppraisalSellPlanSettings';
import {
  SellPlanLegend,
  SellPlanMinerals,
  SellPlanTable,
  SellPlanToBuy,
  type SellPlanGain,
} from './AppraisalSellPlanTable';
import type { BuildSite } from './useAppraisalBlueprints';
import type { CopyList, CopyListTexts } from './useAppraisalCopyLists';

const GROUP_ORDER: readonly SellRoute[] = [
  'refine',
  'build',
  'keep',
  'contract',
  'list',
  'sellNow',
  'turnIn',
  'wait',
];

interface CopyTarget {
  key: string;
  list: CopyList;
  text: string;
  trader?: { key: string; label: string; typeIds: readonly number[] };
}

export interface AppraisalSellPlanProps {
  open: boolean;
  onClose: () => void;
  copyLists: CopyListTexts;
  onCopy: (list: CopyList, trader?: string) => Promise<boolean>;
  settings: SellPlanSettingsValue;
  clearOut: boolean;
  onClearOutChange: (next: boolean) => void;
  sales: (typeId: number) => ItemSales | null;
  mineralNames: ReadonlyMap<number, string>;
  repricing?: boolean;
  buildSite: BuildSite;
}

const sectionId = (key: SellRoute) => `sell-plan-${key}`;

const GAIN_COLUMN: Record<SellRoute, SellPlanGain | null> = {
  refine: 'asIs',
  build: 'buildGain',
  keep: null,
  contract: 'buildGain',
  list: 'listing',
  sellNow: 'listing',
  turnIn: null,
  wait: 'listing',
};

function copyTargets(key: SellRoute, copyLists: CopyListTexts): CopyTarget[] {
  if (key === 'wait' || key === 'keep' || key === 'contract') return [];
  if (key === 'build' && copyLists.build.text === '') return [];
  if (key === 'turnIn') {
    return copyLists.traders.map((trader) => ({
      key: `turnIn:${trader.key}`,
      list: 'turnIn',
      text: trader.text,
      trader,
    }));
  }
  return [{ key, list: key, text: copyLists[key].text }];
}

const copiedId = (target: CopyTarget) => `${target.key}\n${target.text}`;

function CopyListButton({
  target,
  primary,
  onCopy,
}: {
  target: CopyTarget;
  primary: boolean;
  onCopy: (target: CopyTarget) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const { copied, flash } = useCopyFeedback<'copied' | 'failed'>(2000);
  return (
    <Button
      size="sm"
      variant={primary ? 'primary' : 'ghost'}
      onClick={() => void onCopy(target).then((ok) => flash(ok ? 'copied' : 'failed'))}
    >
      <Icon.CopyToClipboard aria-hidden="true" />
      {copied === 'copied'
        ? t('market.appraisal.sellPlan.copied')
        : copied === 'failed'
          ? t('market.appraisal.sellPlan.copyFailed')
          : t('market.appraisal.sellPlan.copyList')}
    </Button>
  );
}

function netOf(groups: AppraisalSellGroups, items: readonly AppraisalItem[]) {
  return items.reduce((sum, item) => sum + (groups.figures.get(item)?.net ?? 0), 0);
}

function CopiedMark() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-1 text-xs font-normal text-success">
      <Icon.Done aria-hidden="true" className="size-3.5" />
      {t('market.appraisal.sellPlan.copied')}
    </span>
  );
}

function reprocessedUnits(
  key: SellRoute,
  groups: AppraisalSellGroups
): ReadonlyMap<number, number> {
  return new Map(
    groups.minerals
      .filter(({ surplus, to }) => surplus > 0 && to === key)
      .map(({ typeId, surplus }) => [typeId, surplus])
  );
}

function helpLines(
  key: SellRoute,
  items: readonly AppraisalItem[],
  groups: AppraisalSellGroups,
  freeSlots: number | null,
  buildSite: BuildSite,
  t: Translate
): string[] {
  const facility =
    buildSite.facility === 'npcStation'
      ? t('market.appraisal.sellPlan.npcStation')
      : FACILITY_PRESETS[buildSite.facility].name;
  const notes = [t(`market.appraisal.sellPlan.how.${key}`, { system: buildSite.system, facility })];
  if (key === 'list') {
    notes.push(
      freeSlots === null
        ? t('market.appraisal.sellPlan.fillsNoLimit')
        : t('market.appraisal.sellPlan.fills', { used: groups.slotsUsed, free: freeSlots })
    );
  }
  const slow = items.filter((item) => groups.slow.has(item)).length;
  if (slow > 0 && (key === 'list' || key === 'wait')) {
    notes.push(t('market.appraisal.sellPlan.slow', { count: slow }));
  }
  const moved = items.filter((item) => groups.cleared.has(item)).length;
  if (moved > 0) notes.push(t('market.appraisal.sellPlan.moved', { count: moved }));
  return notes;
}

function PlanTotal({ total }: { total: number }) {
  const { t } = useTranslation();
  const label = t('market.appraisal.sellPlan.total');
  return (
    <div className="flex items-center gap-x-2">
      <span className="flex items-center gap-1 text-xs text-text-dim">
        <span>{label}</span>
        <InfoTooltip label={label} content={t('market.appraisal.sellPlan.totalHelp')} />
      </span>
      <IskAmount value={total} className="text-base font-semibold tabular-nums" />
    </div>
  );
}

function SummaryTiles({
  shown,
}: {
  shown: readonly { key: SellRoute; items: readonly AppraisalItem[] }[];
}) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  return (
    <nav aria-label={t('market.appraisal.sellPlan.groupsNav')} className="flex flex-wrap gap-1.5">
      {shown.map(({ key, items }) => (
        <a
          key={key}
          href={`#${sectionId(key)}`}
          onClick={(e) => {
            e.preventDefault();
            const section = document.getElementById(sectionId(key));
            const pinned = e.currentTarget.closest('nav')?.parentElement;
            if (phone && section && pinned) {
              section.style.scrollMarginTop = `${pinned.offsetHeight}px`;
            }
            section?.scrollIntoView({ block: 'start' });
          }}
          className={`inline-flex items-center gap-1.5 rounded-xs border border-line px-2 text-xs hover:bg-panel-2 ${tappableRowClassName}`}
        >
          <span className="text-accent">{t(`market.appraisal.sellPlan.section.${key}`)}</span>
          <span className="tabular-nums text-text-dim">{formatCount(items.length)}</span>
        </a>
      ))}
    </nav>
  );
}

function StepHeader({
  number,
  name,
  count,
  total,
  titleId,
  current,
  done,
  help,
  action,
}: {
  number: number;
  name: string;
  count: number;
  total: number | null;
  titleId: string;
  current: boolean;
  done: boolean;
  help: readonly string[];
  action: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={`flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 rounded-xs border-l-2 bg-panel-2 px-2 py-1 ${current ? 'border-accent' : 'border-transparent'}`}
    >
      <h3 id={titleId} className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
        {number}. {name}
        <span className="text-xs font-normal tabular-nums text-text-dim">{formatCount(count)}</span>
        {done && <CopiedMark />}
      </h3>
      <InfoTooltip
        glyph="info"
        label={t('market.appraisal.sellPlan.stepHelp', { step: name })}
        content={
          <span className="flex flex-col gap-1">
            {help.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        }
      />
      <span className="ml-auto flex items-center gap-3">
        {total !== null && (
          <IskAmount value={total} className="text-sm font-semibold tabular-nums" />
        )}
        {action}
      </span>
    </div>
  );
}

export function AppraisalSellPlan({
  open,
  onClose,
  copyLists,
  onCopy,
  settings,
  clearOut,
  onClearOutChange,
  sales,
  mineralNames,
  repricing = false,
  buildSite,
}: AppraisalSellPlanProps) {
  const { t } = useTranslation();
  const phone = useIsPhone();
  const [copied, setCopied] = useState<ReadonlySet<string>>(new Set());
  const [unsoldOpen, setUnsoldOpen] = useState(false);
  const groups = copyLists.groups;
  if (groups === null) return null;
  const shown = GROUP_ORDER.map((key) => ({ key, items: groups[key] })).filter(
    ({ items }) => items.length > 0
  );
  const nextKey = shown
    .flatMap(({ key }) => copyTargets(key, copyLists))
    .find((target) => !copied.has(copiedId(target)))?.key;

  async function copy(target: CopyTarget) {
    const ok = await onCopy(target.list, target.trader?.key);
    if (ok) setCopied((prev) => new Set(prev).add(copiedId(target)));
    return ok;
  }

  const copyButton = (target: CopyTarget) => (
    <CopyListButton
      key={target.key}
      target={target}
      primary={target.key === nextKey}
      onCopy={copy}
    />
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('market.appraisal.sellPlan.title')}
      placement={phone ? 'sheet-full' : 'wide'}
    >
      <IskFigureGroup className="relative">
        <div className="z-10 -mx-2 mb-4 border-line bg-panel px-2 py-2 max-sm:contents sm:sticky sm:-top-3 sm:flex sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2 sm:border-b">
          <div inert={repricing} className={cx('max-sm:mb-2', repricing && 'opacity-50')}>
            <PlanTotal total={groups.total} />
          </div>
          <div
            inert={repricing}
            className={cx(
              'max-sm:sticky max-sm:-top-3 max-sm:z-10 max-sm:-mx-3 max-sm:border-b max-sm:border-line max-sm:bg-panel max-sm:px-3 max-sm:py-2',
              repricing && 'opacity-50'
            )}
          >
            <SummaryTiles shown={shown} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 max-sm:mt-2 max-sm:mb-4">
            <AppraisalSellPlanSettings {...settings} />
            <span className="flex items-center gap-1">
              <label className={`flex items-center gap-2 text-xs ${tappableRowClassName}`}>
                <Checkbox checked={clearOut} onChange={(e) => onClearOutChange(e.target.checked)} />
                {t('market.appraisal.sellPlan.sellEverything')}
              </label>
              <InfoTooltip
                label={t('market.appraisal.sellPlan.sellEverything')}
                content={t('market.appraisal.sellPlan.sellEverythingHelp')}
              />
            </span>
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="text-sm text-text-dim">{t('market.appraisal.sellPlan.empty')}</p>
        ) : (
          <div
            inert={repricing}
            aria-busy={repricing}
            className={cx('flex flex-col gap-6', repricing && 'opacity-50')}
          >
            {shown.map(({ key, items }, index) => {
              const targets = copyTargets(key, copyLists);
              const current = targets.some((target) => target.key === nextKey);
              const done =
                targets.length > 0 && targets.every((target) => copied.has(copiedId(target)));
              const titleId = `${sectionId(key)}-title`;
              return (
                <section
                  key={key}
                  id={sectionId(key)}
                  aria-labelledby={titleId}
                  className="flex scroll-mt-24 flex-col gap-2 sm:scroll-mt-28"
                >
                  <StepHeader
                    number={index + 1}
                    name={t(`market.appraisal.sellPlan.section.${key}`)}
                    count={items.length}
                    total={key === 'refine' || key === 'keep' ? null : netOf(groups, items)}
                    titleId={titleId}
                    current={current}
                    done={done}
                    help={helpLines(key, items, groups, settings.freeSlots, buildSite, t)}
                    action={
                      key !== 'turnIn' && key !== 'build' && targets[0] && copyButton(targets[0])
                    }
                  />
                  {key !== 'turnIn' && <SellPlanLegend items={items} groups={groups} />}
                  {key === 'turnIn' ? (
                    targets.map((target) => (
                      <div key={target.key} className="flex flex-col gap-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="flex flex-1 flex-wrap items-baseline gap-x-2 font-medium">
                            {target.trader?.label}
                            {copied.has(copiedId(target)) && <CopiedMark />}
                          </span>
                          {copyButton(target)}
                        </div>
                        <SellPlanTable
                          items={items.filter((item) =>
                            target.trader?.typeIds.includes(item.typeId)
                          )}
                          groups={groups}
                          label={
                            target.trader?.label ?? t('market.appraisal.sellPlan.section.turnIn')
                          }
                          gain={null}
                          sales={sales}
                        />
                      </div>
                    ))
                  ) : (
                    <SellPlanTable
                      items={items}
                      groups={groups}
                      label={t(`market.appraisal.sellPlan.section.${key}`)}
                      gain={GAIN_COLUMN[key]}
                      sales={sales}
                      reprocessed={reprocessedUnits(key, groups)}
                    />
                  )}
                  {key === 'refine' && groups.minerals.length > 0 && (
                    <SellPlanMinerals minerals={groups.minerals} names={mineralNames} />
                  )}
                  {key === 'build' && groups.toBuy.length > 0 && (
                    <SellPlanToBuy
                      materials={groups.toBuy}
                      action={targets[0] && copyButton(targets[0])}
                    />
                  )}
                </section>
              );
            })}
          </div>
        )}
        {groups.unsold.length > 0 && (
          <Disclosure
            className="mt-6"
            label={t('market.appraisal.sellPlan.unsold')}
            labelAccessory={
              <InfoTooltip
                label={t('market.appraisal.sellPlan.unsold')}
                content={t('market.appraisal.sellPlan.unsoldHelp')}
              />
            }
            trailing={formatCount(groups.unsold.length)}
            expanded={unsoldOpen}
            onToggle={() => setUnsoldOpen((value) => !value)}
          >
            {groups.unsold.map((item) => (
              <p key={item.typeId} className="px-2.5 py-1.5 text-xs">
                {item.name}
              </p>
            ))}
          </Disclosure>
        )}
      </IskFigureGroup>
    </Modal>
  );
}
