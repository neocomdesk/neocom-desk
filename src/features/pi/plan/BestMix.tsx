import { useDeferredValue, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button, Disclosure, RowMoreActions } from '@/components/ui';
import { PlaceLink } from '@/features/entities';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { Facts, OpenRow, type Fact } from '../page/parts';
import type { PlanAdvice } from '../planAdviceModel';
import { usePiSettings } from '../piSettings';
import { useAccountPlan } from '../useAccountPlan';
import { planetList, typeList, units } from '../piText';
import { buildMixView, type MixChange } from './improveView';
import type { PlanPage } from './planPage';
import {
  gainText,
  insteadOfText,
  mixHow,
  mixIntro,
  mixMakeOn,
  morePerDayText,
  thinSalesText,
  uniqueTypes,
} from './planPageText';
import { Art, ProductMenu } from './planParts';

function listFact(key: string, label: string, lines: readonly string[]): Fact[] {
  if (lines.length === 0) return [];
  const value = lines.map((line) => (
    <span key={line} className="block not-first:mt-1">
      {line}
    </span>
  ));
  return [{ key, label, value }];
}

function MixRow({
  change,
  page,
  open,
  onToggle,
}: {
  change: MixChange;
  page: PlanPage;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const { names, hub, planProduct } = page;
  const name = names.type(change.typeId);
  const facts: Fact[] = [
    {
      key: 'on',
      label: t('piPlan.page.mix.makeOn'),
      value: mixMakeOn(t, change, names),
    },
    ...listFact(
      'haul',
      t('piPlan.page.fact.haul'),
      change.hauls.map((move) =>
        t('piPlan.page.mix.haulValue', {
          m3: units(move.m3PerWeek),
          item: names.type(move.typeId),
        })
      )
    ),
    ...(change.buys.length > 0
      ? [
          {
            key: 'buy',
            label: t('piPlan.page.mix.buy'),
            value: (
              <Trans
                t={t}
                i18nKey="piPlan.page.mix.buyAt"
                values={{ items: typeList(names, uniqueTypes(change.buys)), hub: hub.systemName }}
                components={{ place: <PlaceLink id={hub.systemId}>{hub.systemName}</PlaceLink> }}
              />
            ),
          },
        ]
      : []),
    ...listFact(
      'instead',
      t('piPlan.page.mix.insteadOf'),
      change.insteadOf
        .filter((replaced) => replaced.typeIds.length > 0)
        .map((replaced) => insteadOfText(t, change, replaced, names))
    ),
    ...(change.thin
      ? [
          {
            key: 'sales',
            label: t('piPlan.page.fact.sales'),
            value: thinSalesText(t, change.thin, hub.regionName),
          },
        ]
      : []),
  ];
  return (
    <ProductMenu typeId={change.typeId} name={name}>
      <div className="border-t border-line first:border-t-0">
        <OpenRow
          open={open}
          onToggle={onToggle}
          className="min-h-14 py-2"
          detail={
            <div className="space-y-3">
              <Facts facts={facts} />
              <span className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => planProduct(change.typeId)}>
                  {t('piPlan.page.planProduct')}
                </Button>
                <RowMoreActions variant="ghost" size="sm" />
              </span>
            </div>
          }
        >
          <span className="flex w-10 shrink-0 justify-center">
            <Art typeId={change.typeId} />
          </span>
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_1fr_9rem]">
            <span className="text-sm font-semibold text-accent">{name}</span>{' '}
            <span className="order-3 col-span-2 text-sm lg:order-2 lg:col-span-1">
              {mixHow(t, change)}{' '}
              <span className="block text-xs text-text-dim">
                {planetList(names, change.planetIds)}
                {change.thin && (
                  <span className="text-warning">{` · ${t('piPlan.page.flag.thin')}`}</span>
                )}
              </span>
            </span>{' '}
            <span className="order-2 text-right text-xs text-success tabular-nums lg:order-3">
              {gainText(t, change.gainPerDay)}
            </span>
          </span>
        </OpenRow>
      </div>
    </ProductMenu>
  );
}

function Mix({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const { t } = useTranslation();
  const { haulBetweenPlanets, buyTiers } = usePiSettings((state) => state.value);
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const { plan, failed } = useAccountPlan(advice, page.snapshot.pi, {
    haul: haulBetweenPlanets ?? false,
    buyTiers,
    regionId: page.hub.regionId,
  });
  const mix = useMemo(() => buildMixView(advice, plan), [advice, plan]);
  if (failed) {
    return (
      <p className="border-t border-line px-3 py-2 text-xs text-text-dim">
        {t('piPlan.account.failed')}
      </p>
    );
  }
  if (!mix) return null;
  return (
    <Disclosure
      label={t('piPlan.account.title')}
      trailing={morePerDayText(t, mix.morePerDay)}
      expanded={shown}
      onToggle={() => setShown(!shown)}
      className="border-t border-line"
    >
      <p className="px-3 py-2 text-xs text-text-dim">
        {mixIntro(t, mix)}
        {mix.unknownCount > 0 && ` ${t('piPlan.account.unknown', { count: mix.unknownCount })}`}
      </p>
      {mix.changes.map((change) => (
        <MixRow
          key={`${change.typeId}-${change.hostId}`}
          change={change}
          page={page}
          open={open === change.hostId}
          onToggle={() => setOpen(open === change.hostId ? null : change.hostId)}
        />
      ))}
    </Disclosure>
  );
}

export function BestMix({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const painted = useDeferredValue(true, false);
  const hydrated = useHydratedStore(usePiSettings);
  return painted && hydrated ? <Mix advice={advice} page={page} /> : null;
}
