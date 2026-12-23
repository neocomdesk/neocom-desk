import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button, EmptyState, Panel, SegmentedControl, Spinner } from '@/components/ui';
import { useHydratedStore } from '@/lib/useHydratedStore';
import { useRetryFocus } from '@/lib/useRetryFocus';
import { useUrlParam } from '@/lib/useUrlState';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { colonyCountUnknown } from './colonyFillModel';
import { EsiDidntAnswer } from './EsiDidntAnswer';
import { commodityName } from './goalPlannerFormat';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import { plannableGoals } from './goalsParam';
import { PLAN_CUSTOMS_HASH, piPlanProductHref } from './piPlanLink';
import { BestToBuild } from './plan/BestToBuild';
import { ImprovePlan } from './plan/ImprovePlan';
import { MakeProduct, type GoalEdits } from './plan/MakeProduct';
import { PlanOverlays } from './plan/PlanOverlays';
import type { PlanOverlay, PlanPage } from './plan/planPage';
import {
  openingQuestion,
  pickedQuestion,
  planQuestionParam,
  type PlanQuestion,
} from './planQuestion';
import { usePlanPreference } from './planTicksPref';
import { PricesUnavailable } from './PricesUnavailable';
import { plannableTypeIds } from './products';
import { useSellHub } from './sellHub';
import { usePiAdviceInputs, type PiAdviceInputsState } from './usePiAdviceInputs';
import { usePiSnapshot } from './usePiSnapshot';
import { usePlanAdvice } from './usePlanAdvice';

interface Props extends GoalEdits {
  characterId: number;
  seedingGoal: boolean;
  priceLine?: ReactNode;
}

function Loading() {
  const { t } = useTranslation();
  return (
    <div className="flex justify-center py-16">
      <Spinner showLabel label={t('common.loading')} />
    </div>
  );
}

function QuestionPicker({
  question,
  onPick,
}: {
  question: PlanQuestion;
  onPick: (question: PlanQuestion) => void;
}) {
  const { t } = useTranslation();
  return (
    <SegmentedControl
      label={t('piPlan.picker.title')}
      value={question}
      onChange={onPick}
      options={[
        { value: 'make-more', label: t('piPlan.page.question.improve') },
        { value: 'find-best', label: t('piPlan.page.question.build') },
        { value: 'product', label: t('piPlan.page.question.product') },
      ]}
      uppercase={false}
      className="max-md:flex max-md:w-full [&>button]:max-md:flex-1 [&>button]:max-md:px-1.5"
    />
  );
}

function NoColonies({
  characterId,
  unknown,
  onBuild,
}: {
  characterId: number;
  unknown: boolean;
  onBuild: () => void;
}) {
  const { t } = useTranslation();
  const hint = unknown
    ? 'piPlan.noColoniesUnknownHint'
    : characterId === VISITOR_OWNER_ID
      ? 'piPlan.page.none.loggedOut'
      : 'piPlan.page.none.hint';
  return (
    <Panel padded={false}>
      <EmptyState
        title={t(unknown ? 'piPlan.noColoniesUnknownTitle' : 'piPlan.page.none.title')}
        hint={t(hint)}
        action={
          <Button variant="primary" onClick={onBuild}>
            {t('piPlan.page.none.build')}
          </Button>
        }
      />
    </Panel>
  );
}

function PlanBody({
  snapshot,
  characterId,
  question,
  inputs,
  onPick,
  priceLine,
  goals,
  onGoalsChange,
  disabled,
  onDisabledChange,
}: GoalEdits & {
  snapshot: GoalPlannerSnapshot;
  characterId: number;
  question: PlanQuestion;
  inputs: PiAdviceInputsState;
  onPick: (question: PlanQuestion) => void;
  priceLine: ReactNode;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { hash, search, key: locationKey } = useLocation();
  const preference = usePlanPreference((state) => state.value);
  const preferenceHydrated = useHydratedStore(usePlanPreference);
  const state = usePlanAdvice(snapshot, characterId, preference);
  const { hub, buybackPct } = useSellHub();
  const { pi, colonies } = snapshot;
  const noColonies = colonies.length === 0;
  const priced = inputs.status !== 'prices-failed';
  const blocked = noColonies && question !== 'find-best';

  const [overlay, setOverlay] = useState<PlanOverlay | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  if (hash === PLAN_CUSTOMS_HASH && !blocked && landed !== locationKey) {
    setLanded(locationKey);
    setOverlay({ kind: 'customs' });
  }

  const plannable = useMemo(() => plannableTypeIds(pi), [pi]);
  const known = useMemo(() => plannableGoals(goals, plannable), [goals, plannable]);
  useEffect(() => {
    if (known.length !== goals.length) onGoalsChange(known);
  }, [known, goals, onGoalsChange]);

  const picked = useRef<number[] | null>(null);
  const changeDisabled = (ids: number[]) => {
    picked.current = ids;
    onDisabledChange(ids);
  };
  const close = () => {
    setOverlay(null);
    if (picked.current) onDisabledChange(picked.current);
    picked.current = null;
  };

  const page = useMemo(
    (): PlanPage => ({
      characterId,
      snapshot,
      hub,
      buybackPct,
      priced,
      names: {
        type: (typeId) => commodityName(typeId, pi),
        planet: (id) => snapshot.planetNames.get(id) ?? t('pi.planetLabel', { id }),
        system: (id) => snapshot.systemNames.get(id) ?? t('piShared.systemLabel', { id }),
      },
      show: setOverlay,
      planProduct: (typeId) => {
        navigate(piPlanProductHref(typeId, search), { replace: overlay !== null });
        setOverlay(null);
      },
    }),
    [characterId, snapshot, hub, buybackPct, priced, pi, t, navigate, search, overlay]
  );
  const advice = state.status === 'ready' || state.status === 'prices-failed' ? state.advice : null;
  const input = inputs.status === 'loading' ? null : inputs.input;

  return (
    <>
      {blocked ? (
        <NoColonies
          characterId={characterId}
          unknown={colonyCountUnknown(snapshot)}
          onBuild={() => onPick('find-best')}
        />
      ) : question === 'product' ? (
        <MakeProduct
          input={input}
          page={page}
          goals={known}
          onGoalsChange={onGoalsChange}
          disabled={disabled}
        />
      ) : !priced ? (
        <Panel>
          <EmptyState variant="inline" title={t('piPlan.page.needsPrices')} />
        </Panel>
      ) : state.status === 'error' ? (
        <EmptyState title={t('piPlan.find.failedTitle')} hint={t('piPlan.find.failedHint')} />
      ) : advice === null || !preferenceHydrated ? (
        <Loading />
      ) : question === 'make-more' ? (
        <ImprovePlan advice={advice} page={page} />
      ) : (
        <BestToBuild advice={advice} page={page} />
      )}
      {!blocked && priced && priceLine}
      <PlanOverlays
        overlay={overlay}
        onClose={close}
        advice={advice}
        input={input}
        page={page}
        edits={{ goals: known, onGoalsChange, disabled, onDisabledChange: changeDisabled }}
      />
    </>
  );
}

export function PlanPanel({ characterId, seedingGoal, priceLine, ...edits }: Props) {
  const { t } = useTranslation();
  const { snapshot, failed, retrying, retry } = usePiSnapshot(characterId);
  const navigate = useNavigate();
  const { hash, search } = useLocation();
  const [urlQuestion, setUrlQuestion] = useUrlParam('q', planQuestionParam);
  const inputs = usePiAdviceInputs(snapshot, characterId, 'isk');
  const pick = (next: PlanQuestion) => {
    if (next === urlQuestion && hash !== '') navigate({ search }, { replace: true });
    else setUrlQuestion(next, { clearHash: true });
  };
  const goalCount = edits.goals.length + (seedingGoal ? 1 : 0);
  const question =
    pickedQuestion(urlQuestion, hash) ??
    (snapshot || goalCount > 0
      ? openingQuestion({ goalCount, colonyCount: snapshot?.colonies.length ?? 0 }).question
      : null);

  const [resultRef, armRetryFocus] = useRetryFocus(
    !snapshot || retrying ? 'busy' : snapshot.fetchFailed ? 'failed' : 'ok',
    characterId
  );

  if (failed) {
    return <EmptyState title={t('piPlan.loadFailedTitle')} hint={t('piPlan.loadFailedHint')} />;
  }
  return (
    <div ref={resultRef} tabIndex={-1} className="space-y-3 outline-none">
      {inputs.status === 'prices-failed' && !snapshot?.fetchFailed && <PricesUnavailable />}
      {question && <QuestionPicker question={question} onPick={pick} />}
      {snapshot?.fetchFailed ? (
        <EsiDidntAnswer
          retrying={retrying}
          onRetry={() => {
            armRetryFocus();
            retry();
          }}
        />
      ) : snapshot && question ? (
        <PlanBody
          key={characterId}
          snapshot={snapshot}
          characterId={characterId}
          question={question}
          inputs={inputs}
          onPick={pick}
          priceLine={priceLine}
          {...edits}
        />
      ) : (
        <Loading />
      )}
    </div>
  );
}
