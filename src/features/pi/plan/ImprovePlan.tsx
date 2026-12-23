import { useEffect, useMemo, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router-dom';
import {
  Button,
  Disclosure,
  IskAmount,
  Panel,
  RowMoreActions,
  SegmentedControl,
  buttonClassName,
} from '@/components/ui';
import { focusRingClassName } from '@/components/ui/controlStyles';
import { PI_COLONIES_PATH } from '@/features/character/boardItemHref';
import { cx } from '@/lib/cx';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { Facts, Headline, HeadlineTitle, OpenRow } from '../page/parts';
import { PlanetImage } from '../PlanetImage';
import type { PlanAdvice } from '../planAdviceModel';
import { usePlanPreference, usePlanTicks } from '../planTicksPref';
import { BestMix } from './BestMix';
import { buildImproveView, type ImproveChange, type ImproveView } from './improveView';
import type { PlanPage } from './planPage';
import {
  alternativeText,
  changeFigure,
  haulRhythm,
  headlineKey,
  iskEffectText,
  keptReason,
  quickWinsText,
  tripsText,
  typeList,
  units,
} from './planPageText';
import { Art, ProductMenu, Section } from './planParts';
import { RebuildSteps } from './RebuildSteps';
import { pruneRebuildTicks } from './rebuildChecklist';

function ChangeRow({
  change,
  byHaul,
  page,
  open,
  onToggle,
}: {
  change: ImproveChange;
  byHaul: boolean;
  page: PlanPage;
  open: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const [other, setOther] = useState(false);
  const { names } = page;
  const { alternative } = change;
  return (
    <ProductMenu typeId={change.toTypeId} name={names.type(change.toTypeId)}>
      <div className="border-t border-line first:border-t-0">
        <OpenRow
          id={change.anchor}
          open={open}
          onToggle={onToggle}
          className="min-h-14 py-2"
          detail={
            <div className="space-y-4 pt-2">
              <RebuildSteps change={change} names={names} />
              {byHaul && <p className="text-xs text-text-dim">{iskEffectText(t, change)}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
                {alternative && (
                  <Button size="sm" aria-expanded={other} onClick={() => setOther(!other)}>
                    {t(other ? 'piPlan.page.improve.altHide' : 'piPlan.page.improve.altShow')}
                  </Button>
                )}
                <RowMoreActions variant="ghost" size="sm" />
                {alternative && other && (
                  <span className="flex items-center gap-2">
                    <Art typeId={alternative.typeId} size={20} />
                    {names.type(alternative.typeId)}{' '}
                    <span className="text-xs text-text-dim">
                      {alternativeText(t, alternative, byHaul)}
                    </span>
                  </span>
                )}
              </div>
            </div>
          }
        >
          <span className="flex w-10 shrink-0 justify-center">
            <PlanetImage type={change.planetType} size={40} />
          </span>
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_1fr_9rem]">
            <span className="text-sm font-semibold text-accent">
              {names.planet(change.planetId)}
            </span>{' '}
            <span className="order-3 col-span-2 flex flex-wrap items-center gap-1.5 text-sm lg:order-2 lg:col-span-1">
              {change.fromTypeIds.map((typeId) => (
                <span key={typeId} className="flex items-center gap-1.5">
                  <Art typeId={typeId} size={20} />
                  {names.type(typeId)}{' '}
                </span>
              ))}
              <span aria-hidden="true" className="text-text-dim">
                →
              </span>{' '}
              <span className="sr-only">{t('piPlan.page.improve.to')}</span>{' '}
              <Art typeId={change.toTypeId} size={20} />
              {names.type(change.toTypeId)}
            </span>{' '}
            <span className="order-2 text-right text-xs text-success tabular-nums lg:order-3">
              {changeFigure(t, change, byHaul)}
            </span>
          </span>
        </OpenRow>
      </div>
    </ProductMenu>
  );
}

function ImproveHeadline({ view, byHaul }: { view: ImproveView; byHaul: boolean }) {
  const { t } = useTranslation();
  const setPreference = usePlanPreference((state) => state.setValue);
  const { changeCount, todayPerDay, afterPerDay, todayM3PerWeek, afterM3PerWeek, unknownColonies } =
    view.headline;
  return (
    <Headline
      aside={
        <SegmentedControl
          label={t('piPlan.make.matters')}
          size="sm"
          uppercase={false}
          value={view.preference}
          onChange={(next) => void setPreference(next)}
          options={[
            { value: 'isk', label: t('piPlan.make.mostIsk') },
            { value: 'haul', label: t('piPlan.make.leastHauling') },
          ]}
        />
      }
    >
      <HeadlineTitle>
        {changeCount === 0
          ? t('piPlan.page.improve.none')
          : t('piPlan.page.improve.title', { count: changeCount })}
      </HeadlineTitle>
      {!byHaul && todayPerDay !== null && (
        <p className="text-sm text-text-dim">
          <Trans
            t={t}
            i18nKey={`piPlan.page.improve.${headlineKey(view)}`}
            count={changeCount}
            components={{
              today: <IskAmount value={todayPerDay} decimals={0} className="font-bold text-text" />,
              after: (
                <IskAmount
                  value={afterPerDay ?? todayPerDay}
                  decimals={0}
                  className="font-bold text-success"
                />
              ),
            }}
          />
        </p>
      )}
      {byHaul && todayM3PerWeek !== null && afterM3PerWeek !== null && (
        <p className="text-sm text-text-dim">
          <Trans
            t={t}
            i18nKey={
              changeCount === 0 ? 'piPlan.page.improve.haulNow' : 'piPlan.page.improve.haulAfter'
            }
            values={{ now: units(todayM3PerWeek), after: units(afterM3PerWeek) }}
            components={{
              today: <strong className="text-text" />,
              later: <strong className="text-success" />,
            }}
          />
        </p>
      )}
      {unknownColonies > 0 && (
        <p className="text-xs text-text-dim">
          {t('piPlan.page.improve.leftOut', { count: unknownColonies })}
        </p>
      )}
    </Headline>
  );
}

function usePrunedTicks(view: ImproveView, advice: PlanAdvice, characterId: number) {
  const ticked = usePlanTicks((state) => state.value);
  const setTicked = usePlanTicks((state) => state.setValue);
  const hydrated = useHydratedStore(usePlanTicks);
  useEffect(() => {
    if (!hydrated) return;
    const live = new Set(view.changes.flatMap((change) => change.tickIds));
    const notRead = new Set(advice.excluded.map((colony) => colony.planetId));
    const kept = pruneRebuildTicks(ticked, characterId, advice.colonies, live, notRead);
    if (kept.length !== ticked.length) void setTicked(kept);
  }, [hydrated, ticked, setTicked, view.changes, advice, characterId]);
}

export function ImprovePlan({ advice, page }: { advice: PlanAdvice; page: PlanPage }) {
  const { t } = useTranslation();
  const { snapshot, characterId, names } = page;
  const { hash, key: locationKey } = useLocation();
  const view = useMemo(
    () =>
      buildImproveView({
        advice,
        pi: snapshot.pi,
        characterId,
        colonies: snapshot.colonies,
        accountPlan: null,
      }),
    [advice, snapshot, characterId]
  );
  const [open, setOpen] = useState<number | null>(null);
  const [keptOpen, setKeptOpen] = useState(false);
  const [landed, setLanded] = useState<string | null>(null);
  const anchor = hash.slice(1);
  const linked = view.changes.find((change) => change.anchor === anchor);
  const linkedKept = view.kept.some((colony) => colony.anchor === anchor);
  if ((linked || linkedKept) && landed !== locationKey) {
    setLanded(locationKey);
    if (linked) setOpen(linked.planetId);
    else setKeptOpen(true);
  }
  useEffect(() => {
    if (landed === null) return;
    const row = document.getElementById(anchor);
    if (!row) return;
    (row.querySelector<HTMLElement>('button') ?? row).focus({ preventScroll: true });
    row.scrollIntoView?.({ block: 'start' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landed]);
  usePrunedTicks(view, advice, characterId);

  const byHaul = view.preference === 'haul';
  const { hauling, quickWins } = view;
  return (
    <>
      <ImproveHeadline view={view} byHaul={byHaul} />
      {view.changes.length > 0 && (
        <Panel title={t('piPlan.page.improve.change')} padded={false}>
          {view.changes.map((change) => (
            <ChangeRow
              key={change.planetId}
              change={change}
              byHaul={byHaul}
              page={page}
              open={open === change.planetId}
              onToggle={() => setOpen(open === change.planetId ? null : change.planetId)}
            />
          ))}
        </Panel>
      )}
      <Panel padded={false}>
        {view.kept.length > 0 && (
          <Disclosure
            label={t('piPlan.page.improve.leave')}
            trailing={t('piPlan.page.improve.leaveCount', { count: view.kept.length })}
            expanded={keptOpen}
            onToggle={() => setKeptOpen(!keptOpen)}
          >
            <ul>
              {view.kept.map((colony) => (
                <li
                  key={colony.planetId}
                  id={colony.anchor}
                  tabIndex={-1}
                  className={cx(
                    'flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5 text-xs',
                    focusRingClassName
                  )}
                >
                  {colony.planetType && <PlanetImage type={colony.planetType} size={20} />}
                  <span className="min-w-24 font-semibold">{names.planet(colony.planetId)}</span>
                  {colony.typeIds.length > 0 && (
                    <span className="min-w-32 text-text-dim">
                      {typeList(names, colony.typeIds)}
                    </span>
                  )}
                  <span className={colony.measured ? 'text-text-dim' : 'text-warning'}>
                    {keptReason(t, colony)}
                  </span>
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
        {hauling.m3PerWeek !== null && hauling.m3PerTrip !== null && (
          <Section
            title={t('piPlan.haulTitle')}
            summary={t('piPlan.page.m3PerWeek', { m3: units(hauling.m3PerWeek) })}
          >
            <Facts
              facts={[
                {
                  key: 'trip',
                  label: t('piPlan.page.improve.trip'),
                  value: tripsText(t, hauling.m3PerTrip, hauling.tripsPerWeek),
                },
                {
                  key: 'rhythm',
                  label: t('piPlan.page.improve.youHaul'),
                  value: haulRhythm(t, hauling.haulDays),
                },
              ]}
            />
            {!hauling.complete && (
              <p className="pt-2 text-xs text-text-dim">{t('piPlan.make.haulPartial')}</p>
            )}
          </Section>
        )}
        {!byHaul && <BestMix advice={advice} page={page} />}
      </Panel>
      {quickWins.count > 0 && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          {quickWinsText(t, quickWins.gainPerDay)}
          <Link to={PI_COLONIES_PATH} className={buttonClassName({ size: 'sm' })}>
            {t('piPlan.page.toColonies')}
          </Link>
        </p>
      )}
    </>
  );
}
