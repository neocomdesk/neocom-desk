import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Button,
  Modal,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  StatChip,
  StatChips,
} from '@/components/ui';
import { Disclosure } from '@/components/ui/Disclosure';
import { IncompleteNotice } from '@/components/ui/IncompleteNotice';
import { DataGate } from '@/components/DataGate';
import type { BuildPlanRecord } from '@/db';
import { buyListText, type OreOrdering } from '@/engine/industry/oreBuyPlan';
import type { OwnedQuantityFor, OwnedStockChange } from '@/engine/industry/ownedStockOffer';
import type { OwnedStockScope } from '@/engine/industry/types';
import { supplyRows } from '@/engine/industry/mineralSourcing';
import { OneOffHubField } from '@/features/market/HubMenu';
import { RefiningSetupChips } from '@/features/refining/RefiningSetupChips';
import { getTradeHub, type TradeHub } from '@/market/hubs';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { formatIsk } from '@/lib/isk';
import type { GroupStockClaims } from '@/engine/industry/groupStockClaims';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { useIsPhone } from '@/lib/useIsPhone';
import type { CorpOwnedStockState } from '../corpOwnedStock';
import { formatVolume } from '../format';
import { OwnedStockScopeControl } from '../OwnedStockScopeControl';
import { BuyTable } from './BuyTable';
import { PhoneBuy } from './PhoneBuy';
import { PhoneOwnOre } from './PhoneOwnOre';
import { HubCompare } from './HubCompare';
import { OwnOreTable } from './OwnOreTable';
import { SupplyTable } from './SupplyTable';
import { useHubComparison } from './useHubComparison';
import { useMineralSourcing } from './useMineralSourcing';

type BuyAs = 'ore' | 'minerals';

function Step({ step, title, controls, children }: StepProps) {
  return (
    <section className="space-y-2 border-t border-line py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 className="font-semibold">
          {step} · {title}
        </h3>
        <div className="flex flex-wrap items-center gap-2 has-[>.grid]:w-full">{controls}</div>
      </div>
      {children}
    </section>
  );
}

interface StepProps {
  step: number;
  title: string;
  controls?: ReactNode;
  children: ReactNode;
}

function PhoneField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-xs text-text-dim">{label}</p>
      {children}
    </div>
  );
}

function PhoneSelect<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: V;
  onChange: (value: V) => void;
  options: readonly { value: V; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as V)}>
      <SelectTrigger aria-label={label} size="sm" className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function MineralSourcingDialog({
  open,
  onClose,
  hub: planHub,
  needs,
  required,
  plan,
  corpOwnedStock,
  haveFor,
  claimsFor,
  onApplyHave,
  onSetHave,
  onUseHave,
  onClearHave,
  onScopeChange,
  scopeTypeIds,
}: {
  open: boolean;
  onClose: () => void;
  hub: TradeHub;
  needs: Readonly<Record<number, number>>;
  required: Readonly<Record<number, number>>;
  plan: Pick<BuildPlanRecord, 'countOwnedOre' | 'includeCorpAssets' | 'ownedStockScope'>;
  corpOwnedStock: CorpOwnedStockState;
  haveFor: OwnedQuantityFor;
  claimsFor?: (typeID: number) => GroupStockClaims | null;
  onApplyHave: (changes: readonly OwnedStockChange[]) => void;
  onSetHave: (typeId: number, quantity: number | undefined) => void;
  onUseHave: (changes: readonly OwnedStockChange[]) => void;
  onClearHave: (rows: readonly { typeID: number }[]) => void;
  onScopeChange: (scope: OwnedStockScope | undefined) => void;
  scopeTypeIds?: readonly number[];
}) {
  const { t } = useTranslation();
  const isPhone = useIsPhone();
  const [hubId, setHubId] = useState(planHub.id);
  const hub = hubId === planHub.id ? planHub : (getTradeHub(hubId) ?? planHub);
  const [ordering, setOrdering] = useState<OreOrdering>('cost');
  const [picked, setPicked] = useState<BuyAs | null>(null);
  const [typed, setTyped] = useState<ReadonlySet<number>>(new Set<number>());
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [howOpen, setHowOpen] = useState(false);
  const [unusedOpen, setUnusedOpen] = useState(false);
  const [betterOpen, setBetterOpen] = useState(true);
  const { copied, flash } = useCopyFeedback<'buy' | 'reprocess' | 'buyFailed' | 'reprocessFailed'>(
    2000
  );
  const model = useMineralSourcing({
    needs,
    required,
    hub,
    ordering,
    overrides,
    plan,
    corpOwnedStock,
    haveFor,
    claimsFor,
    scopeTypeIds,
    typed,
  });
  const { sourcing, summary, name, pricing } = model;
  const comparison = useHubComparison(open);
  const OwnOreList = isPhone ? PhoneOwnOre : OwnOreTable;
  const BuyList = isPhone ? PhoneBuy : BuyTable;
  const betterSoldOres = model.ownedOres.filter((o) => o.betterSold);
  const usedOres = model.ownedOres.filter((o) => !o.betterSold && o.unitsUsed > 0);
  const unusedOres = model.ownedOres.filter((o) => !o.betterSold && o.unitsUsed === 0);
  const toggleOre = (typeId: number) => {
    const ore = model.ownedOres.find((o) => o.typeId === typeId);
    if (!ore) return;
    const next = new Map(overrides);
    if (!next.delete(typeId)) next.set(typeId, !ore.included);
    setOverrides(next);
  };
  const proceeds =
    betterSoldOres.reduce((sum, o) => sum + (o.sellsFor ?? 0), 0) * (1 - model.salesTaxPct / 100);

  const purchases = sourcing?.route.purchases ?? [];
  const oreShort = purchases.some((p) => model.shortage(p.typeId));
  const oreAdvised =
    purchases.length > 0 && !oreShort && (summary?.saving == null || summary.saving > 0);
  const buyAs: BuyAs = picked ?? (oreAdvised ? 'ore' : 'minerals');
  const option = summary?.[buyAs];
  const buyList = option?.lines ?? [];
  const short = Object.keys(sourcing?.remaining ?? {}).length > 0;
  const { direct } = model;
  const needed = new Set(sourcing?.coverage.map((c) => c.typeId));
  const amounts = (
    of: Readonly<Record<number, number>> | undefined,
    keep: (id: number) => boolean
  ) =>
    Object.entries(of ?? {})
      .filter(([id]) => keep(Number(id)))
      .map(([id, quantity]) => `${name(Number(id))} ${formatCount(quantity)}`)
      .join(', ');
  const alsoLeft = amounts(sourcing?.route.leftovers, (id) => !needed.has(id));
  const shortSide = direct?.reason === 'short' ? direct.typeIds : [];
  const saving = pricing || oreShort ? null : (summary?.saving ?? null);
  const reprocessList =
    sourcing?.owned.map((u) => ({ typeId: u.typeId, units: u.unitsUsed })) ?? [];
  const copyBuy = buyList.length > 0 && !(buyAs === 'ore' && (oreShort || purchases.length === 0));

  const { haveChanges } = model;

  const shownSaving = buyAs === 'ore' ? saving : null;

  const requiredRows = Object.entries(required).map(([id, quantity]) => ({
    typeID: Number(id),
    quantity,
  }));
  const useAll = () =>
    onUseHave(
      requiredRows.flatMap(({ typeID, quantity }) => {
        const from = haveFor(typeID);
        const to = Math.min(quantity, model.available(typeID));
        return to === (from ?? 0) ? [] : [{ typeID, from, to }];
      })
    );

  async function copy(which: 'buy' | 'reprocess', list: { typeId: number; units: number }[]) {
    try {
      await writeToClipboard(buyListText(list, name));
      flash(which);
    } catch {
      flash(`${which}Failed`);
    }
  }

  const copyLabel = (which: 'buy' | 'reprocess') =>
    copied === which
      ? t('industry.minerals.copied')
      : copied === `${which}Failed`
        ? t('industry.minerals.copyFailed')
        : t(which === 'buy' ? 'industry.minerals.copyBuy' : 'industry.minerals.copyReprocess');

  const optionLabel = (value: BuyAs) => {
    const spend = summary?.[value].spend;
    const base = t(value === 'ore' ? 'industry.minerals.asOre' : 'industry.minerals.asMinerals');
    return spend == null || (value === 'ore' && purchases.length === 0)
      ? base
      : `${base} · ${formatIsk(spend)}`;
  };
  const hubField = (size: 'sm' | 'md', className?: string) => (
    <OneOffHubField
      value={hub.id}
      onChange={setHubId}
      label={t('industry.minerals.hubField')}
      size={size}
      className={className}
    />
  );
  const orderingOptions: { value: OreOrdering; label: string }[] = [
    { value: 'cost', label: t('industry.minerals.cheapest') },
    { value: 'volume', label: t('industry.minerals.lightest') },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      placement={isPhone ? 'sheet-full' : 'wide'}
      title={t('industry.minerals.title')}
      footer={
        model.ready && haveChanges.length > 0 ? (
          <div className="flex justify-end">
            <Button
              onClick={() => {
                onApplyHave(haveChanges);
                onClose();
              }}
            >
              {t('industry.minerals.addToHave')}
            </Button>
          </div>
        ) : undefined
      }
    >
      <div className="space-y-3 text-sm">
        <DataGate
          status={model.failed ? 'failed' : 'ok'}
          title={t('industry.minerals.loadFailed')}
          onRetry={() => {
            setHubId(planHub.id);
            model.retry();
          }}
        >
          {!model.ready || !sourcing || !summary || !option ? (
            <>
              {hubField('md')}
              <Spinner size="sm" showLabel label={t('industry.minerals.loading')} />
            </>
          ) : (
            <>
              <StatChips>
                <StatChip
                  emphasis
                  label={t('industry.minerals.spend')}
                  value={
                    option.spend === null
                      ? '—'
                      : t('industry.minerals.isk', { amount: formatIsk(option.spend) })
                  }
                />
                {shownSaving !== null && (
                  <StatChip
                    label={t(
                      shownSaving > 0 ? 'industry.minerals.saves' : 'industry.minerals.costsMore'
                    )}
                    value={t('industry.minerals.isk', { amount: formatIsk(Math.abs(shownSaving)) })}
                    tooltip={
                      summary.spareValue > 0
                        ? t('industry.minerals.spareCredit', {
                            amount: formatIsk(summary.spareValue),
                          })
                        : undefined
                    }
                  />
                )}
                {proceeds > 0 && (
                  <StatChip
                    label={t('industry.minerals.oreToSell')}
                    value={t('industry.minerals.isk', { amount: formatIsk(proceeds) })}
                    tooltip={t('industry.minerals.oreToSellHint')}
                  />
                )}
                <StatChip label={t('industry.minerals.haul')} value={formatVolume(option.volume)} />
              </StatChips>
              {summary.minerals.spend === null && (
                <p className="text-warning">{t('industry.minerals.unpriced')}</p>
              )}
              <Step
                step={1}
                title={t('industry.minerals.supplyTitle')}
                controls={
                  <OwnedStockScopeControl
                    scope={plan.ownedStockScope}
                    detectedStock={model.detectedStock}
                    detection={model.detection}
                    onChange={onScopeChange}
                    action={
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" onClick={useAll}>
                          {t('industry.useAllOwned')}
                        </Button>
                        <Button size="sm" onClick={() => onClearHave(requiredRows)}>
                          {t('industry.useNoneOwned')}
                        </Button>
                      </div>
                    }
                  />
                }
              >
                <SupplyTable
                  rows={supplyRows(required, option.coverage)}
                  name={name}
                  available={model.available}
                  onSetHave={(typeId, quantity) => {
                    setTyped(new Set(typed).add(typeId));
                    onSetHave(typeId, quantity);
                  }}
                />
              </Step>

              <Step
                step={2}
                title={t('industry.minerals.ownTitle')}
                controls={
                  <>
                    <RefiningSetupChips short={isPhone} />
                    {reprocessList.length > 0 && (
                      <Button size="sm" onClick={() => void copy('reprocess', reprocessList)}>
                        {copyLabel('reprocess')}
                      </Button>
                    )}
                  </>
                }
              >
                {model.ownedOres.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noOwnOre')}</p>
                ) : (
                  <>
                    {usedOres.length > 0 && (
                      <OwnOreList ores={usedOres} name={name} onToggle={toggleOre} />
                    )}
                    {betterSoldOres.length > 0 && (
                      <Disclosure
                        label={t('industry.minerals.betterSold', { count: betterSoldOres.length })}
                        expanded={betterOpen}
                        onToggle={() => setBetterOpen(!betterOpen)}
                      >
                        <OwnOreList ores={betterSoldOres} name={name} onToggle={toggleOre} />
                      </Disclosure>
                    )}
                    {unusedOres.length > 0 && (
                      <Disclosure
                        label={t('industry.minerals.otherOres', { count: unusedOres.length })}
                        expanded={unusedOpen}
                        onToggle={() => setUnusedOpen(!unusedOpen)}
                      >
                        <OwnOreList ores={unusedOres} name={name} onToggle={toggleOre} />
                      </Disclosure>
                    )}
                  </>
                )}
                {model.incompleteCharacters.length > 0 && (
                  <IncompleteNotice
                    hint={t('industry.minerals.incomplete', {
                      names: model.incompleteCharacters.join(', '),
                    })}
                  />
                )}
              </Step>

              <Step
                step={3}
                title={t('industry.minerals.buyTitle')}
                controls={
                  <>
                    {isPhone ? (
                      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
                        <PhoneField label={t('industry.minerals.hubField')}>
                          {hubField('sm', 'w-full')}
                        </PhoneField>
                        {short && (
                          <PhoneField label={t('industry.minerals.buyField')}>
                            <PhoneSelect<BuyAs>
                              label={t('industry.minerals.buyAs')}
                              value={buyAs}
                              onChange={setPicked}
                              options={[
                                { value: 'ore', label: t('industry.minerals.oreShort') },
                                { value: 'minerals', label: t('industry.minerals.asMinerals') },
                              ]}
                            />
                          </PhoneField>
                        )}
                        {buyAs === 'ore' && purchases.length > 0 && (
                          <PhoneField label={t('industry.minerals.ordering')}>
                            <PhoneSelect<OreOrdering>
                              label={t('industry.minerals.ordering')}
                              value={ordering}
                              onChange={setOrdering}
                              options={orderingOptions}
                            />
                          </PhoneField>
                        )}
                      </div>
                    ) : (
                      <>
                        {hubField('md')}
                        {short && (
                          <SegmentedControl<BuyAs>
                            label={t('industry.minerals.buyAs')}
                            value={buyAs}
                            onChange={setPicked}
                            options={[
                              { value: 'ore', label: optionLabel('ore') },
                              { value: 'minerals', label: optionLabel('minerals') },
                            ]}
                          />
                        )}
                        {buyAs === 'ore' && purchases.length > 0 && (
                          <SegmentedControl<OreOrdering>
                            label={t('industry.minerals.ordering')}
                            value={ordering}
                            onChange={setOrdering}
                            options={orderingOptions}
                          />
                        )}
                      </>
                    )}
                    {copyBuy && (
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={pricing}
                        onClick={() => void copy('buy', buyList)}
                      >
                        {copyLabel('buy')}
                      </Button>
                    )}
                  </>
                }
              >
                {pricing && <p className="text-text-dim">{t('industry.minerals.pricing')}</p>}
                {!short ? (
                  <p className="text-success">{t('industry.minerals.allCovered')}</p>
                ) : buyAs === 'ore' && purchases.length === 0 ? (
                  <p className="text-text-dim">{t('industry.minerals.noRoute')}</p>
                ) : (
                  <BuyList
                    rows={buyList}
                    name={name}
                    showGives={buyAs === 'ore'}
                    hub={hub.systemName}
                    shortage={model.shortage}
                  />
                )}
                {buyAs === 'ore' && purchases.length > 0 && !pricing && (
                  <>
                    {shortSide.length > 0 && (
                      <p className="text-text-dim">
                        {t('industry.minerals.sideShort', {
                          hub: hub.systemName,
                          names: shortSide.map(name).join(', '),
                        })}
                      </p>
                    )}
                    {alsoLeft && (
                      <p className="text-text-dim">
                        {t('industry.minerals.alsoLeft', { items: alsoLeft })}
                      </p>
                    )}
                  </>
                )}
                {buyAs === 'minerals' && saving !== null && saving < 0 && (
                  <p className="text-text-dim">
                    {t('industry.minerals.directCheaper', { amount: formatIsk(-saving) })}
                  </p>
                )}
              </Step>

              {short && model.compareInput && (
                <HubCompare
                  comparison={comparison}
                  input={{ ...model.compareInput, ordering, buyAs }}
                  baseline={hub}
                  name={name}
                  disabled={pricing}
                />
              )}

              <Disclosure
                label={t('industry.minerals.how')}
                expanded={howOpen}
                onToggle={() => setHowOpen(!howOpen)}
              >
                <div className="space-y-1 p-2 text-xs text-text-dim">
                  <p>{t('industry.minerals.howPrices', { hub: hub.systemName })}</p>
                  <p>{t('industry.minerals.howYield')}</p>
                  <p>{t('industry.minerals.howRoute')}</p>
                  <p>{t('industry.minerals.howStock')}</p>
                </div>
              </Disclosure>
            </>
          )}
        </DataGate>
      </div>
    </Modal>
  );
}
