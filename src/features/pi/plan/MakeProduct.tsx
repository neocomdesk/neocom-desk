import { useDeferredValue, useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import { Button, EmptyState, Panel, Spinner, buttonClassName } from '@/components/ui';
import { piTier } from '@/engine/pi/chain';
import type { Goal } from '@/engine/pi/goalTypes';
import { PlaceLink } from '@/features/entities';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { customsRatePercent } from '../customsRate';
import { useGoalPlannerPrefs } from '../goalPlannerPrefs';
import { parseGoals, serializeGoals } from '../goalsParam';
import { Facts, Headline, HeadlineTitle, type Fact } from '../page/parts';
import type { PlanAdviceInput } from '../planAdvice/types';
import { togglePlanned, usePlannedFactories } from '../plannedFactory';
import { useSellHub } from '../sellHub';
import { useHubTradesPerDay } from '../useHubTradesPerDay';
import { usePiPriceVsMedian } from '../usePiPriceVsMedian';
import { piColoniesHref } from '../piPlanLink';
import { planetList, units } from '../piText';
import { GoalRow } from './GoalRow';
import { HaulingTable, NeedsTable } from './GoalTablesView';
import { buildMakeProductView, type PlanetsSummary, type SystemCustoms } from './makeProductView';
import type { PlanPage } from './planPage';
import { basisText, customsText, excludedText } from './planPageText';
import { Section } from './planParts';
import { useGoalJumps } from './useGoalJumps';

export interface GoalEdits {
  goals: Goal[];
  onGoalsChange: (goals: Goal[]) => void;
  disabled: number[];
  onDisabledChange: (ids: number[]) => void;
}

function SystemCustomsLine({
  system,
  all,
  page,
}: {
  system: SystemCustoms;
  all: boolean;
  page: PlanPage;
}) {
  const { t } = useTranslation();
  const name = page.names.system(system.systemId);
  return (
    <span className="block">
      <Trans
        t={t}
        i18nKey={
          system.rate === null
            ? 'piPlan.page.customs.onMixed'
            : all
              ? 'piPlan.page.customs.onAll'
              : 'piPlan.page.customs.on'
        }
        count={system.planetIds.length}
        values={{ percent: customsRatePercent(system.rate ?? 0), system: name }}
        components={{ place: <PlaceLink id={system.systemId}>{name}</PlaceLink> }}
      />
      {system.assumed && (
        <span className="text-warning"> {t('piPlan.page.customs.assumedNote')}</span>
      )}
    </span>
  );
}

function PlanetsSection({ planets, page }: { planets: PlanetsSummary; page: PlanPage }) {
  const { t } = useTranslation();
  const { names, show } = page;
  const load = planets.highestLoad;
  const facts: Fact[] = [
    {
      key: 'customs',
      label: t('piPlan.page.customs.label'),
      value: planets.systems.map((system) => (
        <SystemCustomsLine
          key={system.systemId}
          system={system}
          all={planets.systems.length === 1}
          page={page}
        />
      )),
    },
    ...(load
      ? [
          {
            key: 'load',
            label: t('piPlan.page.customs.load'),
            value: t('piPlan.page.customs.loadValue', {
              planet: names.planet(load.planetId),
              power: load.powerPercent,
              cpu: load.cpuPercent,
            }),
          },
        ]
      : []),
    ...(planets.switchedOffPlanetIds.length > 0
      ? [
          {
            key: 'off',
            label: t('piPlan.page.customs.leftOut'),
            value: planetList(names, planets.switchedOffPlanetIds),
          },
        ]
      : []),
    ...planets.excluded.map(({ planetId, reason }) => ({
      key: `excluded-${planetId}`,
      label: names.planet(planetId),
      value: excludedText(t, reason),
    })),
  ];
  return (
    <Section
      title={t('piPlan.page.customs.title')}
      summary={t('piPlan.page.customs.summary', {
        counted: planets.counted,
        total: planets.total,
        customs: customsText(t, planets.customs),
      })}
    >
      <Facts facts={facts} />
      <div className="pt-3">
        <Button size="sm" onClick={() => show({ kind: 'customs' })}>
          {t('piPlan.page.customs.change')}
        </Button>
      </div>
    </Section>
  );
}

export function MakeProduct({
  input,
  page,
  goals,
  onGoalsChange,
  disabled,
}: Omit<GoalEdits, 'onDisabledChange'> & { input: PlanAdviceInput | null; page: PlanPage }) {
  const { search } = useLocation();
  const { t } = useTranslation();
  const { snapshot, names, hub, characterId, show } = page;
  const { buyTiers } = useSellHub();
  const maxP0Types = useGoalPlannerPrefs((state) => state.value.maxP0Types);
  const planned = usePlannedFactories((state) => state.value);
  const setPlanned = usePlannedFactories((state) => state.setValue);
  const hydrated = useHydratedStore(usePlannedFactories, useGoalPlannerPrefs);

  const goalsKey = useDeferredValue(serializeGoals(goals) ?? '');
  const solved = useMemo(() => parseGoals(goalsKey), [goalsKey]);
  const disabledKey = useDeferredValue(disabled.join(','));
  const disabledSet = useMemo(
    () => new Set(disabledKey === '' ? [] : disabledKey.split(',').map(Number)),
    [disabledKey]
  );
  const goalIds = useMemo(
    () => solved.filter((goal) => goal.unitsPerDay > 0).map((goal) => goal.typeId),
    [solved]
  );
  const tradedIds = useMemo(
    () => goalIds.filter((typeId) => piTier(typeId, snapshot.pi) >= 2),
    [goalIds, snapshot.pi]
  );
  const { trades } = useHubTradesPerDay(tradedIds, hub.regionId);
  const vsMedianPct = usePiPriceVsMedian(goalIds, hub.regionId);
  const jumps = useGoalJumps(snapshot.colonies, hub.systemId);

  const view = useMemo(
    () =>
      input && hydrated
        ? buildMakeProductView({
            advice: input,
            characterId,
            goals: solved,
            disabled: disabledSet,
            planned,
            maxP0Types,
            buyTiers,
            tradesPerDay: trades,
            vsMedianPct,
            ...(jumps ? { jumps } : {}),
          })
        : null,
    [
      input,
      hydrated,
      characterId,
      solved,
      disabledSet,
      planned,
      maxP0Types,
      buyTiers,
      trades,
      vsMedianPct,
      jumps,
    ]
  );
  const rows = new Map(view?.goals.map((row) => [row.typeId, row]));

  return (
    <>
      <Headline>
        <HeadlineTitle>{t('piPlan.page.goal.title')}</HeadlineTitle>
        {goals.length === 0 && (
          <p className="text-xs text-text-dim">{t('piPlan.page.goal.subEmpty')}</p>
        )}
      </Headline>
      <Panel padded={false}>
        {goals.map((goal) => (
          <GoalRow
            key={goal.typeId}
            goal={goal}
            row={rows.get(goal.typeId)}
            page={page}
            onChange={(unitsPerDay) =>
              onGoalsChange(
                goals.map((each) => (each.typeId === goal.typeId ? { ...each, unitsPerDay } : each))
              )
            }
            onRemove={() => onGoalsChange(goals.filter((each) => each.typeId !== goal.typeId))}
            onToggleFix={(id) => void setPlanned(togglePlanned(planned, id))}
          />
        ))}
        <div className="border-t border-line p-2 first:border-t-0">
          <Button size="sm" onClick={() => show({ kind: 'product' })}>
            {t('piPlan.goalAdd')}
          </Button>
        </div>
      </Panel>
      {!view && (
        <div className="flex justify-center py-8">
          <Spinner showLabel label={t('common.loading')} />
        </div>
      )}
      {view?.failed && (
        <EmptyState title={t('piPlan.planFailedTitle')} hint={t('piPlan.planFailedHint')} />
      )}
      {view && (
        <Panel padded={false}>
          {view.goals.map(({ typeId, goalPerDay, tables }) => {
            if (goalPerDay <= 0) return null;
            const product = names.type(typeId);
            const haulTitle = t('piPlan.page.tables.hauling', { product });
            const needsTitle = t('piPlan.page.tables.needs', { product });
            const basis = basisText(t, tables);
            return (
              <div key={typeId} className="border-t border-line first:border-t-0">
                {tables.legs.length > 0 && (
                  <Section
                    title={haulTitle}
                    summary={t('piPlan.page.tables.m3Trip', { m3: units(tables.m3PerTrip) })}
                  >
                    <HaulingTable
                      legs={tables.legs}
                      title={haulTitle}
                      basis={basis}
                      pending={jumps === undefined}
                      page={page}
                    />
                    {tables.basis === 'running' && tables.legs.some((leg) => leg.to !== 'hub') && (
                      <div className="pt-3">
                        <Link
                          to={piColoniesHref(search)}
                          className={buttonClassName({ size: 'sm' })}
                        >
                          {t('piPlan.page.tables.supplyRun')}
                        </Link>
                      </div>
                    )}
                  </Section>
                )}
                <Section
                  title={needsTitle}
                  summary={t('piPlan.page.tables.items', { count: tables.needs.length })}
                >
                  <NeedsTable
                    typeId={typeId}
                    needs={tables.needs}
                    title={needsTitle}
                    basis={basis}
                    page={page}
                  />
                </Section>
              </div>
            );
          })}
          <PlanetsSection planets={view.planets} page={page} />
        </Panel>
      )}
    </>
  );
}
