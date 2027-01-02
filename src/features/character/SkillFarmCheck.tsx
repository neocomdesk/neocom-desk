import { useMemo, useState, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import {
  DataTable,
  IskAmount,
  Spinner,
  StatChip,
  StatChips,
  InfoTooltip,
  entityLinkClassName,
  ValueList,
  ValueRow,
  type DataTableColumn,
} from '@/components/ui';
import { DEFAULT_PLEX_PER_30_DAYS } from '@/engine/omegaCoverage';
import {
  DEFAULT_TRAINING_SLOT_PLEX,
  farmMonth,
  monthlyExtractions,
  type FarmMonth,
} from '@/engine/skills/skillFarm';
import { pricePosition } from '@/engine/market/priceVsMedian';
import { extractorCount } from '@/engine/skills/spExtraction';
import { EditableCell } from '@/features/industry/EditableCell';
import { SourcingInput } from '@/features/industry/SourcingInput';
import {
  useSkillFarmOmegaPlex,
  useSkillFarmSlotPlex,
} from '@/features/character/skillFarmSettings';
import { useSpFarmCharacters } from '@/features/character/spExtractionSettings';
import { netToneClass } from '@/features/character/format';
import { useExtractionPrices } from '@/features/character/useExtractionPrices';
import { useExtractionProfitVsMedian, useFarmTraining } from '@/features/character/useSkillFarm';
import { useEditedCell, type EditedCell } from '@/features/industry/useEditedCell';
import { formatVsMedianPct } from '@/features/market/format';
import { usePlexLoad } from '@/features/market/plexPrice';
import { useRosterNames } from '@/features/overview/widgets/useRosterNames';
import { fixed1 } from '@/lib/fixedFormat';
import { formatCount } from '@/lib/formatCount';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { unmaskCount } from '@/lib/numberMask';

const DASH = '—';

interface PilotRow {
  id: number;
  name: string;
  ready: number | null;
  worthNow: number | null;
  extractions: number | null;
  net: number | null;
  month: FarmMonth;
}

function isk(value: number | null): ReactNode {
  return value === null ? DASH : <IskAmount value={value} decimals={0} />;
}

function signedIsk(value: number | null): ReactNode {
  return <span className={value === null ? '' : netToneClass(value)}>{isk(value)}</span>;
}

function PlexCostLabel({
  kind,
  value,
  fallback,
  cell,
  onCommit,
}: {
  kind: 'omega' | 'slot';
  value: number;
  fallback: number;
  cell: EditedCell;
  onCommit: (next: number) => Promise<void>;
}) {
  const { t } = useTranslation();
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      {t(`skillFarm.${kind}`)}
      <EditableCell
        id={kind}
        cell={cell}
        label={t(`skillFarm.${kind}Edit`)}
        field={(seed, onSettle) => (
          <SourcingInput
            label={t(`skillFarm.${kind}Input`)}
            value={value}
            inputMode="numeric"
            widthClassName="w-20"
            autoFocus
            seed={seed}
            onSettle={onSettle}
            parse={unmaskCount}
            onCommit={(next) => void onCommit(next || fallback)}
          />
        )}
      >
        {value}
      </EditableCell>
      {t('skillFarm.plex')}
    </span>
  );
}

function usePilotIds(names: ReadonlyMap<number, string> | undefined, preferred?: number) {
  const farm = useSpFarmCharacters((state) => state.value);
  const hydrated = useHydratedStore(useSpFarmCharacters);
  return useMemo(() => {
    if (!names || !hydrated) return [];
    const all = [...names.keys()];
    const marked = all.filter((id) => farm.includes(id));
    const listed = marked.length > 0 ? marked : all;
    return preferred !== undefined && names.has(preferred) && !listed.includes(preferred)
      ? [preferred, ...listed]
      : listed;
  }, [names, hydrated, farm, preferred]);
}

export function SkillFarmCheck({ characterId }: { characterId?: number }) {
  const { t } = useTranslation();
  const names = useRosterNames();
  const ids = usePilotIds(names, characterId);
  const prices = useExtractionPrices(ids);
  const training = useFarmTraining(ids);
  const plexLoad = usePlexLoad();
  const omegaPlex = useSkillFarmOmegaPlex((state) => state.value);
  const setOmegaPlex = useSkillFarmOmegaPlex((state) => state.setValue);
  const slotPlex = useSkillFarmSlotPlex((state) => state.value);
  const setSlotPlex = useSkillFarmSlotPlex((state) => state.setValue);
  useHydratedStore(useSkillFarmOmegaPlex, useSkillFarmSlotPlex);
  const [picked, setPicked] = useState<number | null>(null);
  const cell = useEditedCell();
  const plexPrice = plexLoad.data ?? null;

  const rows: PilotRow[] = ids.map((id) => {
    const { totalSp = null, spPerHour = null } = training?.get(id) ?? {};
    const net = prices.netById.get(id) ?? null;
    const ready = totalSp === null ? null : extractorCount(totalSp);
    const extractions =
      totalSp === null || spPerHour === null ? null : monthlyExtractions(totalSp, spPerHour);
    return {
      id,
      name: names?.get(id) ?? '',
      ready,
      worthNow: ready === null || net === null ? null : ready * net,
      extractions,
      net,
      month: farmMonth({
        extractions,
        net,
        extractorPrice: prices.extractorSell,
        plexPrice,
        plexCost: omegaPlex,
      }),
    };
  });
  const selected = rows.find((row) => row.id === (picked ?? characterId)) ?? rows.at(0);
  const vsMedian = useExtractionProfitVsMedian(
    prices.regionId,
    selected && prices.feesById.get(selected.id)
  );

  if (!selected || !prices.loaded || training === null || plexLoad.status === 'loading') {
    return <Spinner block="panel" label={t('common.loading')} />;
  }

  const { month, net, extractions } = selected;
  const slot = farmMonth({
    extractions,
    net,
    extractorPrice: prices.extractorSell,
    plexPrice,
    plexCost: slotPlex,
  });
  const verdict = month.profit === null ? 'unknown' : month.profit > 0 ? 'pays' : 'loses';
  const blankReason = prices.pricesFailed
    ? t('skillFarm.pricesFailed')
    : prices.injectorSell === null || prices.extractorSell === null
      ? t('skillFarm.noOrders', { hub: prices.hubName })
      : training.get(selected.id)?.unreadable
        ? t('skillFarm.unreadable')
        : extractions === null
          ? t('skillFarm.noTraining')
          : plexPrice === null
            ? t('skillFarm.noPlex')
            : null;
  const advice =
    net !== null && net <= 0
      ? t('skillFarm.adviceLoses')
      : vsMedian !== null && pricePosition(vsMedian) === 'below'
        ? t('skillFarm.adviceBelow')
        : null;
  const amount = extractions === null ? DASH : fixed1(extractions);
  const at = (price: number | null, key: 'skillFarm.at' | 'skillFarm.atLessFees') =>
    price === null ? undefined : (
      <Trans i18nKey={key} components={[<IskAmount key="price" value={price} decimals={0} />]} />
    );

  const columns: DataTableColumn<PilotRow>[] = [
    {
      id: 'pilot',
      header: t('skillFarm.column.pilot'),
      stickyStart: true,
      render: (row) =>
        rows.length > 1 ? (
          <span className={entityLinkClassName('font-medium')}>{row.name}</span>
        ) : (
          row.name
        ),
    },
    {
      id: 'ready',
      header: t('skillFarm.column.ready'),
      align: 'right',
      render: (row) => (row.ready === null ? DASH : formatCount(row.ready)),
    },
    {
      id: 'worthNow',
      header: t('skillFarm.column.worthNow'),
      align: 'right',
      render: (row) => isk(row.worthNow),
    },
    {
      id: 'month',
      header: t('skillFarm.column.month'),
      align: 'right',
      render: (row) => signedIsk(row.month.profit),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs text-text-dim">
          {t('skillFarm.subtitle', { name: selected.name, hub: prices.hubName })}
        </p>
        <p
          className={`flex flex-wrap items-baseline justify-between gap-x-3 text-xl font-semibold tabular-nums ${month.profit === null ? '' : netToneClass(month.profit)}`}
        >
          <span>{t(`skillFarm.verdict.${verdict}`)}</span>
          {month.profit !== null && <span>{isk(month.profit)}</span>}
        </p>
        {month.profit === null && blankReason && (
          <p className="text-xs text-text-dim">{blankReason}</p>
        )}
      </div>

      <ValueList>
        <ValueRow
          label={t('skillFarm.sell', { amount })}
          note={at(prices.injectorSell, 'skillFarm.atLessFees')}
          value={isk(month.revenue)}
        />
        <ValueRow
          label={t('skillFarm.buy', { amount })}
          note={at(prices.extractorSell, 'skillFarm.at')}
          value={isk(month.extractorCost === null ? null : -month.extractorCost)}
        />
        <ValueRow
          label={
            <PlexCostLabel
              kind="omega"
              value={omegaPlex}
              fallback={DEFAULT_PLEX_PER_30_DAYS}
              cell={cell}
              onCommit={setOmegaPlex}
            />
          }
          note={at(plexPrice, 'skillFarm.at')}
          value={isk(month.plexIsk === null ? null : -month.plexIsk)}
        />
      </ValueList>

      {month.breakEvenPlex !== null && (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-sm">{t('skillFarm.breakEven')}</span>
          <span className="text-xl font-semibold tabular-nums">{isk(month.breakEvenPlex)}</span>
        </div>
      )}

      <ValueList className="border-y border-line py-2">
        <ValueRow
          label={
            <span className="inline-flex flex-wrap items-center gap-x-1">
              <PlexCostLabel
                kind="slot"
                value={slotPlex}
                fallback={DEFAULT_TRAINING_SLOT_PLEX}
                cell={cell}
                onCommit={setSlotPlex}
              />
              <InfoTooltip
                label={t('common.aboutLabel', { label: t('skillFarm.slot') })}
                content={t('skillFarm.slotHint')}
              />
            </span>
          }
          value={
            slot.profit === null ? (
              DASH
            ) : (
              <span className={netToneClass(slot.profit)}>
                <Trans
                  i18nKey={slot.profit > 0 ? 'skillFarm.slotPays' : 'skillFarm.slotLoses'}
                  components={[<IskAmount key="isk" value={Math.abs(slot.profit)} decimals={0} />]}
                />
              </span>
            )
          }
        />
      </ValueList>

      <StatChips>
        <StatChip label={t('skillFarm.perExtraction')} value={signedIsk(net)} />
        {vsMedian !== null && (
          <StatChip
            label={t('market.itemFacts.vs90d')}
            tooltip={t('skillFarm.vs90dHint')}
            value={formatVsMedianPct(vsMedian)}
          />
        )}
      </StatChips>
      {advice && <p className="text-sm text-warning">{advice}</p>}

      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        label={t('skillFarm.pilots')}
        responsive="table"
        density="compact"
        selectedRowKey={rows.length > 1 ? selected.id : null}
        onRowClick={rows.length > 1 ? (row) => setPicked(row.id) : undefined}
      />
    </div>
  );
}
