import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Disclosure, InfoTooltip, Modal } from '@/components/ui';
import { tappableRowClassName } from '@/components/ui/controlStyles';
import * as Icon from '@/components/ui/icons';
import type { AppraisalItem } from '@/engine/market/appraisal';
import type { AppraisalSellGroups, SellRoute } from '@/engine/market/appraisalSellGroups';
import type { ItemSales } from '@/engine/market/haulingMarket';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import { formatIsk } from '@/lib/isk';
import { formatList } from '@/lib/listFormat';
import type { TradeHub } from '@/market/hubs';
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
  settings: Omit<SellPlanSettingsValue, 'hub' | 'onHubPicked'>;
  clearOut: boolean;
  onClearOutChange: (next: boolean) => void;
  sales: (typeId: number) => ItemSales | null;
  hub: TradeHub;
  onHubPicked: () => void;
  mineralNames: ReadonlyMap<number, string>;
  repricing?: boolean;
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

function fromReprocessing(
  key: SellRoute,
  groups: AppraisalSellGroups,
  names: ReadonlyMap<number, string>
): string {
  if (key !== 'list' && key !== 'sellNow') return '';
  const lines = groups.minerals
    .filter(({ surplus, listed }) => surplus > 0 && listed === (key === 'list'))
    .map(({ typeId, surplus }) => `${formatCount(surplus)} ${names.get(typeId) ?? typeId}`);
  return lines.length === 0 ? '' : formatList(lines);
}

function sectionNotes(
  key: SellRoute,
  items: readonly AppraisalItem[],
  groups: AppraisalSellGroups,
  freeSlots: number | null,
  t: Translate
): string[] {
  const notes = [t(`market.appraisal.sellPlan.how.${key}`)];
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

function SummaryTiles({
  shown,
  groups,
}: {
  shown: readonly { key: SellRoute; items: readonly AppraisalItem[] }[];
  groups: AppraisalSellGroups;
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
            document.getElementById(sectionId(key))?.scrollIntoView({ block: 'start' });
          }}
          className={`flex flex-col justify-center rounded-xs border border-line px-2 py-1 text-xs hover:bg-panel-2 ${tappableRowClassName}`}
        >
          <span>
            <span className="text-accent">{t(`market.appraisal.sellPlan.section.${key}`)}</span>
            <span className="tabular-nums text-text-dim"> · {formatCount(items.length)}</span>
          </span>
          {!phone && (
            <span className="tabular-nums">
              {t('market.appraisal.sellPlan.amount', { amount: formatIsk(netOf(groups, items)) })}
            </span>
          )}
        </a>
      ))}
    </nav>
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
  hub,
  onHubPicked,
  mineralNames,
  repricing = false,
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
      <div className="z-10 -mx-2 sm:sticky sm:-top-3 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line bg-panel px-2 pt-2 pb-2">
        <div inert={repricing} className={cx(repricing && 'opacity-50')}>
          <SummaryTiles shown={shown} groups={groups} />
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <AppraisalSellPlanSettings {...settings} hub={hub} onHubPicked={onHubPicked} />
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
            const reprocessed = fromReprocessing(key, groups, mineralNames);
            return (
              <section
                key={key}
                id={sectionId(key)}
                aria-labelledby={titleId}
                className={`flex flex-col sm:scroll-mt-28 gap-2 border-l-2 pl-3 ${current ? 'border-accent' : 'border-transparent'}`}
              >
                <div className="flex items-start gap-2">
                  <h3
                    id={titleId}
                    className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 text-sm font-semibold"
                  >
                    {index + 1}. {t(`market.appraisal.sellPlan.section.${key}`)}
                    <span className="text-xs font-normal tabular-nums text-text-dim">
                      {formatCount(items.length)}
                    </span>
                    {done && <CopiedMark />}
                  </h3>
                  {key !== 'turnIn' && targets[0] && (
                    <div className="shrink-0">{copyButton(targets[0])}</div>
                  )}
                </div>
                <div className="text-xs text-text-dim">
                  {sectionNotes(key, items, groups, settings.freeSlots, t).map((note) => (
                    <p key={note}>{note}</p>
                  ))}
                  {reprocessed !== '' && (
                    <p>{t('market.appraisal.sellPlan.fromReprocessing', { list: reprocessed })}</p>
                  )}
                  {key !== 'turnIn' && <SellPlanLegend items={items} groups={groups} />}
                </div>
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
                        items={items.filter((item) => target.trader?.typeIds.includes(item.typeId))}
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
                  />
                )}
                {key === 'refine' && groups.minerals.length > 0 && (
                  <SellPlanMinerals minerals={groups.minerals} names={mineralNames} />
                )}
                {key === 'build' && groups.toBuy.length > 0 && (
                  <SellPlanToBuy materials={groups.toBuy} />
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
    </Modal>
  );
}
