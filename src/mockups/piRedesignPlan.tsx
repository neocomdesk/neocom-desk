import { useState, type ReactNode } from 'react';
import {
  Button,
  Checkbox,
  Disclosure,
  EmptyState,
  Panel,
  SegmentedControl,
  TextInput,
  TypeIcon,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { focusRingInsetClassName, rowInteractiveClassName } from '@/components/ui/controlStyles';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { PlanetImage } from '@/features/pi/PlanetImage';
import { piTier } from '@/engine/pi/chain';
import { rawInputsOf } from '@/features/pi/productPlanets';
import { useAsyncLoad } from '@/lib/useAsyncLoad';
import { loadPi } from '@/sde/loadSde';
import {
  BIGGER_CHAINS,
  COLONIES,
  IDEAS,
  MORE_IDEAS,
  NEW_PLANETS,
  HAUL_CHANGES,
  MIX,
  TANOO,
  type BuildIdea,
} from './piRedesignFixtures';
import { Facts, Headline, OpenRow, Tier } from './piRedesignParts';
import { RebuildChecklist } from './piRedesignRebuild';
import { useOverlay, usePriced, type PiState } from './piRedesignOverlayState';
import { PlanFallback } from './piRedesignStates';
import { HaulingTable, NeedsTable } from './piRedesignTables';
import { nameOf, orList, title, useOwnership } from './piRedesignPi';
import { type Scenario } from './piRedesignScenario';

export type PlanQuestion = 'improve' | 'new' | 'product';

const QUESTIONS = [
  { value: 'improve', label: 'Improve my planets' },
  { value: 'new', label: 'Best to build' },
  { value: 'product', label: 'Make a product' },
] as const;

function ChangeRow({
  name,
  extractors,
  figure,
  open,
  onToggle,
  initialDone,
}: {
  name: string;
  extractors: 1 | 2;
  figure: string;
  open: boolean;
  onToggle: () => void;
  initialDone?: readonly string[];
}) {
  const [other, setOther] = useState(false);
  return (
    <OpenRow
      name={name}
      open={open}
      onToggle={onToggle}
      className="min-h-14 py-2"
      detail={
        <div className="space-y-4 pt-2">
          <RebuildChecklist planet={name} extractors={extractors} initialDone={initialDone} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
            <Button size="sm" onClick={() => setOther(!other)}>
              {other ? 'Hide the alternative' : 'See 1 alternative'}
            </Button>
            {other && (
              <span className="flex items-center gap-2">
                <TypeIcon typeId={15317} size={32} width={20} height={20} />
                Genetically Enhanced Livestock
                <span className="text-xs text-text-dim">+650K/day, same buildings</span>
              </span>
            )}
          </div>
        </div>
      }
    >
      <span className="flex w-10 shrink-0 justify-center">
        <PlanetImage type="oceanic" size={40} />
      </span>
      <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_1fr_9rem]">
        <span className="text-sm font-semibold text-accent">{name}</span>
        <span className="order-3 col-span-2 flex flex-wrap items-center gap-1.5 text-sm lg:order-2 lg:col-span-1">
          <TypeIcon typeId={3645} size={32} width={20} height={20} />
          Water
          <span aria-hidden="true" className="text-text-dim">
            →
          </span>
          <TypeIcon typeId={3775} size={32} width={20} height={20} />
          Viral Agent
        </span>
        <span className="order-2 text-right text-xs text-success tabular-nums lg:order-3">
          {figure}
        </span>
      </span>
    </OpenRow>
  );
}

function BestMix({ onPlanProduct }: { onPlanProduct: (typeId: number) => void }) {
  const [shown, setShown] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  return (
    <Disclosure
      label="Best use of all your planets"
      trailing="+1M/day more"
      expanded={shown}
      onToggle={() => setShown(!shown)}
      className="border-t border-line"
    >
      <p className="px-3 py-2 text-xs text-text-dim">
        Est. Change these as well and make 9M a day. It takes hauling between planets and buying
        inputs.
      </p>
      {MIX.map((change) => (
        <OpenRow
          key={change.typeId}
          name={change.name}
          open={open === change.typeId}
          onToggle={() => setOpen(open === change.typeId ? null : change.typeId)}
          className="min-h-14 py-2"
          detail={
            <div className="space-y-3">
              <Facts
                facts={[
                  ...change.facts,
                  ...(change.warn ? [{ label: 'Sales', value: change.warn }] : []),
                ]}
              />
              <Button size="sm" onClick={() => onPlanProduct(change.typeId)}>
                Plan this product
              </Button>
            </div>
          }
        >
          <span className="flex w-10 shrink-0 justify-center">
            <TypeIcon typeId={change.typeId} size={64} width={32} height={32} />
          </span>
          <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_1fr_9rem]">
            <span className="text-sm font-semibold text-accent">{change.name}</span>
            <span className="order-3 col-span-2 text-sm lg:order-2 lg:col-span-1">
              {change.how}
              <span className="block text-xs text-text-dim">
                {change.where}
                {change.warn && <span className="text-warning"> · Thin sales</span>}
              </span>
            </span>
            <span className="order-2 text-right text-xs text-success tabular-nums lg:order-3">
              {change.gain}
            </span>
          </span>
        </OpenRow>
      ))}
    </Disclosure>
  );
}

function Improve({
  initialOpen,
  initialDone,
  initialGoal = 'isk',
  onColonies,
  onPlanProduct,
}: {
  initialOpen: boolean;
  initialDone?: readonly string[];
  initialGoal?: 'isk' | 'haul';
  onColonies: () => void;
  onPlanProduct: (typeId: number) => void;
}) {
  const [open, setOpen] = useState<string | null>(initialOpen ? 't6' : null);
  const [keep, setKeep] = useState(false);
  const [goal, setGoal] = useState<'isk' | 'haul'>(initialGoal);
  const isk = goal === 'isk';
  const changes = isk ? HAUL_CHANGES.slice(0, 1) : HAUL_CHANGES;
  const kept = COLONIES.filter((colony) => !changes.some((change) => change.id === colony.id));
  return (
    <>
      <Headline
        aside={
          <SegmentedControl
            label="What matters more?"
            size="sm"
            uppercase={false}
            value={goal}
            onChange={setGoal}
            options={[
              { value: 'isk', label: 'Most ISK' },
              { value: 'haul', label: 'Least hauling' },
            ]}
          />
        }
      >
        <h2 className="text-lg font-semibold">
          {isk ? '1 planet is worth changing' : '2 planets are worth changing'}
        </h2>
        {isk ? (
          <p className="text-sm text-text-dim">
            <strong className="text-text">5.7M</strong> ISK/day now,{' '}
            <strong className="text-success">8M</strong> with this and your Quick wins
          </p>
        ) : (
          <p className="text-sm text-text-dim">
            <strong className="text-text">22,874 m³</strong> a week now,{' '}
            <strong className="text-success">19,538 m³</strong> after
          </p>
        )}
      </Headline>
      <Panel title="Change" padded={false}>
        {changes.map((change) => (
          <ChangeRow
            key={change.id}
            name={change.name}
            extractors={change.extractors}
            figure={isk ? '+698.5K/day' : `−${change.saves} m³ a week`}
            open={open === change.id}
            onToggle={() => setOpen(open === change.id ? null : change.id)}
            initialDone={initialDone}
          />
        ))}
      </Panel>
      <Panel padded={false}>
        <Disclosure
          label="Leave as they are"
          trailing={`${kept.length} planets`}
          expanded={keep}
          onToggle={() => setKeep(!keep)}
        >
          {kept.map((colony) => (
            <p key={colony.id} className="flex items-center gap-3 px-3 py-1.5 text-xs">
              <PlanetImage type={colony.type} size={20} />
              <span className="w-24 font-semibold">{colony.name}</span>
              <span className="text-text-dim">{colony.product}</span>
            </p>
          ))}
        </Disclosure>
        <Section title="Hauling" summary={`${isk ? '21,206' : '19,538'} m³ a week`}>
          <Facts
            facts={[
              { label: 'Each trip', value: `${isk ? '3,029' : '2,791'} m³, 7 trips a week` },
              { label: 'You haul', value: 'Every day. Change it with the gear above.' },
            ]}
          />
        </Section>
        {isk && <BestMix onPlanProduct={onPlanProduct} />}
      </Panel>
      <p className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        Do what Colonies lists first: +1.6M ISK/day, no rebuild.
        <Button size="sm" onClick={onColonies}>
          Go to Colonies
        </Button>
      </p>
    </>
  );
}

function IdeaRow({
  idea,
  hasColonies,
  initialOpen = false,
}: {
  idea: BuildIdea;
  hasColonies: boolean;
  initialOpen?: boolean;
}) {
  const show = useOverlay();
  const [open, setOpen] = useState(initialOpen);
  const planetName = title(idea.planet);
  const mine = COLONIES.filter((colony) => colony.type === idea.planet).map((c) => c.name);
  return (
    <OpenRow
      name={idea.name}
      open={open}
      onToggle={() => setOpen(!open)}
      className="min-h-12 py-1.5"
      detail={
        <div className="space-y-3">
          <Facts
            facts={[
              { label: 'Build', value: idea.setup },
              {
                label: 'Planet',
                value: hasColonies ? `${planetName}: you have ${mine.join(' and ')}` : planetName,
              },
              { label: 'Haul', value: `${idea.haul} m³ a week` },
              ...(idea.warn ? [{ label: idea.warn.label, value: idea.warn.full }] : []),
            ]}
          />
          <Button size="sm" onClick={() => show({ kind: 'how', typeId: idea.typeId })}>
            Show me how
          </Button>
        </div>
      }
    >
      <TypeIcon typeId={idea.typeId} size={64} width={32} height={32} />
      <span className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[1fr_12rem_7rem_7rem]">
        <span className="flex min-w-0 items-center gap-2">
          <span className="text-sm font-semibold text-accent">{idea.name}</span>
          <Tier tier={idea.tier} />
        </span>
        <span className="order-3 col-span-2 flex items-center gap-2 text-xs lg:order-2 lg:col-span-1">
          <PlanetImage type={idea.planet} size={20} />
          {planetName}
          {idea.warn && <span className="text-warning">{idea.warn.short}</span>}
        </span>
        <span className="text-right text-xs text-text-dim tabular-nums max-lg:hidden lg:order-3">
          {`${idea.haul} m³/wk`}
        </span>
        <span className="order-2 text-right text-sm font-semibold tabular-nums lg:order-4">
          {idea.isk}
          <span className="text-xs font-normal text-text-dim">/day</span>
        </span>
      </span>
    </OpenRow>
  );
}

function AddPlanet() {
  const own = useOwnership();
  const priced = usePriced();
  const show = useOverlay();
  const load = useAsyncLoad(loadPi);
  return (
    <Panel title="What if I add a planet?" meta="6 of 6 planet slots used" padded={false}>
      <p className="border-b border-line px-3 py-2 text-xs text-text-dim">
        What a planet type you don't have would let you make. You would give up Tanoo VI, your
        lowest{priced && ' at 650.4K a day'}.
      </p>
      {NEW_PLANETS.map((planet) => (
        <PickRow
          key={planet.type}
          name={planet.label}
          onClick={() => show({ kind: 'planet', type: planet.type })}
          art={<PlanetImage type={planet.type} size={32} />}
          note={
            load.status === 'ready'
              ? `${own.unlockedBy(planet.type, load.data).length} new products, best is ${planet.product}`
              : ''
          }
          figure={`+${planet.gain}/day`}
          good
        />
      ))}
    </Panel>
  );
}

function PickRow({
  name,
  art,
  note,
  figure,
  good = false,
  onClick,
}: {
  name: string;
  art: ReactNode;
  note: string;
  figure: string;
  good?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className={cx(
        'flex min-h-12 w-full items-center gap-3 border-t border-line px-3 py-1.5 text-left first:border-t-0',
        rowInteractiveClassName,
        focusRingInsetClassName
      )}
    >
      {art}
      <span className="grid min-w-0 flex-1 gap-x-4 lg:grid-cols-[16rem_1fr] lg:items-center">
        <span className="text-sm font-semibold text-accent">{name}</span>
        <span className="text-xs text-text-dim">{note}</span>
      </span>
      <span className={cx('shrink-0 text-xs tabular-nums', good && 'text-success')}>{figure}</span>
      <Icon.GoTo className="size-4 shrink-0 text-text-dim" />
    </button>
  );
}

function BestToBuild({ initialOpen, hasColonies }: { initialOpen: boolean; hasColonies: boolean }) {
  const show = useOverlay();
  const [tier, setTier] = useState<'any' | '1' | '2'>('any');
  const [more, setMore] = useState(false);
  const fits = (idea: BuildIdea) => tier === 'any' || String(idea.tier) === tier;
  const shown = [...IDEAS, ...(more ? MORE_IDEAS : [])].filter(fits);
  return (
    <>
      <Headline
        aside={
          <SegmentedControl
            label="Make"
            size="sm"
            uppercase={false}
            value={tier}
            onChange={setTier}
            options={[
              { value: 'any', label: 'Any' },
              { value: '1', label: 'P1' },
              { value: '2', label: 'P2' },
            ]}
          />
        }
      >
        <h2 className="text-lg font-semibold">
          {hasColonies ? 'Best for your planet types' : 'Best to build on one planet'}
        </h2>
        <p className="text-xs text-text-dim">ISK a day from one typical planet</p>
      </Headline>
      <Panel padded={false}>
        {shown.map((idea, index) => (
          <IdeaRow
            key={idea.typeId}
            idea={idea}
            hasColonies={hasColonies}
            initialOpen={initialOpen && index === 0}
          />
        ))}
        <div className="border-t border-line p-2">
          <Button size="sm" onClick={() => setMore(!more)}>
            {more ? 'Show fewer' : 'Show more products'}
          </Button>
        </div>
      </Panel>
      {hasColonies && (
        <>
          <AddPlanet />
          <Panel title="Bigger chains" meta="Est., multi-planet, needs hauling" padded={false}>
            {BIGGER_CHAINS.map((chain) => (
              <PickRow
                key={chain.typeId}
                name={chain.name}
                onClick={() => show({ kind: 'chain', typeId: chain.typeId })}
                art={<TypeIcon typeId={chain.typeId} size={64} width={32} height={32} />}
                note="Your planet types can make it between them"
                figure={`${chain.isk}/day`}
              />
            ))}
          </Panel>
        </>
      )}
    </>
  );
}

function Section({
  title,
  summary,
  children,
}: {
  title: string;
  summary: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Disclosure
      label={title}
      trailing={summary}
      expanded={open}
      onToggle={() => setOpen(!open)}
      className="border-t border-line first:border-t-0"
    >
      <div className="p-3">{children}</div>
    </Disclosure>
  );
}

function GoalRow({
  typeId,
  name,
  value,
  onChange,
  made,
  goal,
  children,
}: {
  typeId: number;
  name: string;
  value: string;
  onChange: (value: string) => void;
  made: number;
  goal: number;
  children: ReactNode;
}) {
  const covered = goal > 0 && made >= goal;
  return (
    <div className="grid gap-x-6 gap-y-3 border-t border-line px-3 py-3 first:border-t-0 lg:grid-cols-[17rem_1fr]">
      <span className="flex items-center gap-2 self-start text-sm">
        <TypeIcon typeId={typeId} size={64} width={32} height={32} />
        <span className="flex-1 font-semibold">{name}</span>
        <TextInput
          size="sm"
          aria-label={`${name} per day`}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          inputMode="numeric"
          className="w-16 text-right tabular-nums"
        />
        <span className="text-xs text-text-dim">/day</span>
      </span>
      <div className="max-w-xl min-w-0 space-y-2 text-sm">
        <p className="flex items-center gap-2 lg:min-h-7" aria-live="polite">
          {covered ? (
            <Icon.Done className="size-4 shrink-0 text-success" />
          ) : (
            <Icon.Warn className="size-4 shrink-0 text-warning" />
          )}
          <span className="tabular-nums">
            {goal > 0
              ? `${formatCount(made)} of ${formatCount(goal)} a day`
              : 'Set how many you want'}
          </span>
          <ProgressBar
            label={name}
            decorative
            value={made}
            max={goal || 1}
            tone={covered ? 'success' : 'warning'}
            className="max-w-60 flex-1"
          />
        </p>
        {children}
      </div>
    </div>
  );
}

function ExtraGoal({ typeId }: { typeId: number }) {
  const show = useOverlay();
  const own = useOwnership();
  const priced = usePriced();
  const [value, setValue] = useState('10');
  const load = useAsyncLoad(loadPi);
  if (load.status !== 'ready') return null;
  const pi = load.data;
  const missing = own.missingRaws(typeId, pi).map((raw) => nameOf(raw, pi));
  const makers = own.makersOf(nameOf(typeId, pi));
  const big = piTier(typeId, pi) > 2;
  const warn = priced && IDEAS.find((idea) => idea.typeId === typeId)?.warn?.full;
  return (
    <GoalRow
      typeId={typeId}
      name={nameOf(typeId, pi)}
      value={value}
      onChange={setValue}
      made={0}
      goal={Math.max(0, Math.floor(Number(value) || 0))}
    >
      <p>
        {makers.length > 0
          ? `You make this on ${orList(makers, 'and')}.`
          : missing.length > 0
            ? `None of your planets has ${orList(missing)}.`
            : `None of your planets makes it yet. ${
                big
                  ? 'They have all its raw materials between them.'
                  : `Raw materials: ${orList(
                      rawInputsOf(typeId, pi).map((raw) => nameOf(raw, pi)),
                      'and'
                    )}.`
              }`}
      </p>
      {warn && <p className="text-xs text-warning">{warn}</p>}
      <Button size="sm" onClick={() => show({ kind: 'chain', typeId })}>
        See what it takes
      </Button>
    </GoalRow>
  );
}

function MakeProduct({
  scenario,
  extraGoals,
  onColonies,
}: {
  scenario: Scenario;
  extraGoals: readonly number[];
  onColonies: () => void;
}) {
  const show = useOverlay();
  const priced = usePriced();
  const [robotics, setRobotics] = useState('30');
  const { made, goal, planned } = scenario;
  return (
    <>
      <Headline>
        <h2 className="text-lg font-semibold">Can my planets make this?</h2>
        <p className="text-xs text-text-dim">
          Set how many you want a day. Each product says what is in the way.
        </p>
      </Headline>
      <Panel padded={false}>
        <GoalRow
          typeId={9832}
          name="Coolant"
          value={scenario.goalText}
          onChange={scenario.setGoalText}
          made={made}
          goal={goal}
        >
          {scenario.canAdd ? (
            <label className="flex cursor-pointer items-start gap-2 touch:min-h-9">
              <Checkbox
                checked={planned}
                onChange={(event) => scenario.setPlanned(event.target.checked)}
              />
              <span className="min-w-0 flex-1">
                Add a second Coolant factory on Tanoo I
                <span className="block text-xs text-text-dim">
                  Tanoo I has room. Send {formatCount(960 + (Math.min(goal, 240) - 120) * 8)}{' '}
                  Electrolytes a day from Tanoo V, up from 960.
                </span>
              </span>
              <span className="shrink-0 text-xs text-success tabular-nums">
                {priced && scenario.gain}
              </span>
            </label>
          ) : (
            <p className="text-text-dim">The factory you have on Tanoo I covers it.</p>
          )}
          {scenario.tooMuch && (
            <p className="text-text-dim">
              Tanoo I has room for 2 factories, so 240 a day is the most.
            </p>
          )}
        </GoalRow>
        <GoalRow
          typeId={9848}
          name="Robotics"
          value={robotics}
          onChange={setRobotics}
          made={0}
          goal={Math.max(0, Math.floor(Number(robotics) || 0))}
        >
          <p>Toxic Metals and Chiral Structures are missing. One Lava or Plasma planet has both.</p>
          <Button size="sm" onClick={() => show({ kind: 'planet', type: 'lava' })}>
            What if I add a Lava planet?
          </Button>
        </GoalRow>
        {extraGoals.map((typeId) => (
          <ExtraGoal key={typeId} typeId={typeId} />
        ))}
        <div className="border-t border-line p-2">
          <Button size="sm" onClick={() => show({ kind: 'product' })}>
            Add a product
          </Button>
        </div>
      </Panel>
      <Panel padded={false}>
        <Section
          title="Hauling for Coolant"
          summary={`${formatCount(scenario.inputVolume + scenario.outputVolume)} m³ a trip`}
        >
          <HaulingTable scenario={scenario} />
          <div className="pt-3">
            <Button size="sm" onClick={onColonies}>
              See the supply run
            </Button>
          </div>
        </Section>
        <Section title="Everything Coolant needs" summary="5 items">
          <NeedsTable scenario={scenario} />
        </Section>
        <Section title="Planets and customs" summary="6 of 6 · 10% customs">
          <Facts
            facts={[
              { label: 'Customs', value: '10% on all 6 planets in', place: TANOO },
              { label: 'Highest load', value: 'Tanoo I: power 75%, CPU 35%' },
            ]}
          />
          <div className="pt-3">
            <Button size="sm" onClick={() => show({ kind: 'customs' })}>
              Change planets or customs
            </Button>
          </div>
        </Section>
      </Panel>
    </>
  );
}

export function PlanView({
  question,
  onQuestion,
  initialOpen = false,
  initialDone,
  initialGoal,
  scenario,
  extraGoals,
  onColonies,
  onPlanProduct,
  state,
  onRetry,
}: {
  question: PlanQuestion;
  onQuestion: (question: PlanQuestion) => void;
  initialOpen?: boolean;
  initialDone?: readonly string[];
  initialGoal?: 'isk' | 'haul';
  scenario: Scenario;
  extraGoals: readonly number[];
  onColonies: () => void;
  onPlanProduct: (typeId: number) => void;
  state: PiState;
  onRetry: () => void;
}) {
  const noColonies = state === 'none' || state === 'loggedOut';
  const blocked = state === 'failed' || state === 'loading' || (noColonies && question !== 'new');
  const unranked = state === 'noPrices' && question !== 'product';
  return (
    <>
      <SegmentedControl
        label="What do you want to do?"
        value={question}
        onChange={onQuestion}
        options={QUESTIONS}
        uppercase={false}
        className="max-md:flex max-md:w-full [&>button]:max-md:flex-1 [&>button]:max-md:px-1.5"
      />
      {blocked && (
        <PlanFallback state={state} onBuild={() => onQuestion('new')} onRetry={onRetry} />
      )}
      {unranked && (
        <Panel>
          <EmptyState
            variant="inline"
            title="This ranks by ISK, so it needs prices. Make a product works without them."
          />
        </Panel>
      )}
      {!blocked && !unranked && question === 'improve' && (
        <Improve
          initialOpen={initialOpen}
          initialDone={initialDone}
          initialGoal={initialGoal}
          onColonies={onColonies}
          onPlanProduct={onPlanProduct}
        />
      )}
      {!blocked && !unranked && question === 'new' && (
        <BestToBuild initialOpen={initialOpen} hasColonies={!noColonies} />
      )}
      {!blocked && question === 'product' && (
        <MakeProduct scenario={scenario} extraGoals={extraGoals} onColonies={onColonies} />
      )}
    </>
  );
}
