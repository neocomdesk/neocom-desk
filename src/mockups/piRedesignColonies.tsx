import { Link } from 'react-router-dom';
import { inlineLinkClassName } from '@/components/ui/controlStyles';
import { useState } from 'react';
import {
  Button,
  Checkbox,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  FilterChip,
  IconButton,
  Panel,
  TypeIcon,
  textActionClassName,
} from '@/components/ui';
import * as Icon from '@/components/ui/icons';
import { NativeSelect } from '@/components/ui/NativeSelect';
import { characterAvatarBoxClassName } from '@/components/ui/characterAvatarBox';
import { samplePortraitDataUri } from '@/storybook/sampleData';
import { PlanetImage } from '@/features/pi/PlanetImage';
import { multibuyText } from '@/engine/market/haulingPlan';
import { writeToClipboard } from '@/lib/clipboard';
import { formatCount } from '@/lib/formatCount';
import { cx } from '@/lib/cx';
import { useCopyFeedback } from '@/lib/useCopyFeedback';
import { ME, type ColonyGroup, type ForecastLine, type SampleColony } from './piRedesignFixtures';
import { useOverlay, usePriced } from './piRedesignOverlayState';
import { Facts, Headline, OpenRow } from './piRedesignParts';
import { type Scenario } from './piRedesignScenario';

const WHEN_TONE = { danger: 'text-danger', warning: 'text-warning', dim: 'text-text-dim' };

const WHEN_CELL = 'order-3 col-span-2 text-xs tabular-nums lg:order-2 lg:col-span-1';
const TODO_CELL = 'order-4 col-span-2 min-w-0 max-lg:empty:hidden lg:order-3 lg:col-span-1';
const FIGURE_CELL =
  'order-2 self-start pt-0.5 text-right lg:self-center lg:pt-0 text-xs tabular-nums lg:order-4';

const ROW_GRID =
  'grid min-w-0 flex-1 grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5 lg:grid-cols-[13rem_13rem_1fr_9rem]';

function MoreMenu({ colony }: { colony: SampleColony }) {
  const show = useOverlay();
  const [note, setNote] = useState<string | null>(null);
  return (
    <span className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton icon={<Icon.More />} label={`More actions for ${colony.name}`} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          {!colony.pilot && (
            <DropdownMenuItem onSelect={() => show({ kind: 'richness', colonyId: colony.id })}>
              Set what is rich here
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setNote('Template copied')}>
            Copy template
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setNote('Template downloaded')}>
            Download template
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setNote('Opened in EVE')}>Open in EVE</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <span role="status" className="text-xs text-text-dim">
        {note}
      </span>
    </span>
  );
}

function Forecast({ lines }: { lines: readonly ForecastLine[] }) {
  return (
    <div className="space-y-1">
      <h4 className="text-xs font-semibold">What happens next</h4>
      <ul className="space-y-1">
        {lines.map((line) => (
          <li
            key={line.name}
            className="grid grid-cols-[1.25rem_1fr] items-center gap-x-2 text-xs sm:grid-cols-[1.25rem_11rem_1fr]"
          >
            {line.icon === 'pad' ? (
              <Icon.PiLaunchpad className="size-5 text-text-dim" />
            ) : (
              <TypeIcon typeId={line.icon} size={32} width={20} height={20} />
            )}
            <span>{line.name}</span>
            <span className={cx('max-sm:col-start-2', WHEN_TONE[line.tone])}>
              {line.when}
              {line.at && <span className="text-text-dim">{` · ${line.at}`}</span>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AlertOffer() {
  const [step, setStep] = useState<'offer' | 'on' | 'gone'>('offer');
  if (step === 'gone') return null;
  return (
    <Panel padded={false}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 text-xs text-text-dim">
        <p role="status" className="min-w-0 flex-1 basis-64">
          {step === 'on'
            ? 'Extractor alerts are on. With the app closed, they cover the times known when you last opened it.'
            : 'Get an alert on this device before an extractor stops, even when Neocom Desk is closed.'}
        </p>
        {step === 'on' && (
          <Link to="/settings/notifications" className={inlineLinkClassName}>
            Notification settings
          </Link>
        )}
        {step === 'offer' && (
          <Button size="sm" onClick={() => setStep('on')}>
            Alert me
          </Button>
        )}
        <IconButton
          size="sm"
          icon={<Icon.Close />}
          label="Dismiss extractor alert offer"
          onClick={() => setStep('gone')}
        />
      </div>
    </Panel>
  );
}

function ColonyDetail({
  colony,
  scenario,
  onPlan,
  onMap,
}: {
  colony: SampleColony;
  scenario: Scenario | null;
  onPlan: () => void;
  onMap: (typeId: number) => void;
}) {
  const priced = usePriced();
  const [switched, setSwitched] = useState(false);
  const [expected, setExpected] = useState(false);
  const [ticked, setTicked] = useState<readonly string[]>([]);
  const isDone = (step: SampleColony['steps'][number]) =>
    step.plans && scenario ? scenario.planned : ticked.includes(step.id);
  const toggle = (step: SampleColony['steps'][number]) =>
    step.plans && scenario
      ? scenario.setPlanned(!scenario.planned)
      : setTicked(
          ticked.includes(step.id) ? ticked.filter((id) => id !== step.id) : [...ticked, step.id]
        );
  return (
    <div className="space-y-3">
      {colony.steps.length > 0 && (
        <ul className="space-y-1.5">
          {colony.steps.map((step) => (
            <li key={step.id} className="flex flex-wrap items-center gap-x-3">
              <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm touch:min-h-9">
                <Checkbox checked={isDone(step)} onChange={() => toggle(step)} />
                <span className={cx('min-w-0 flex-1', isDone(step) && 'text-text-dim')}>
                  {step.text}
                </span>
                {priced && step.worth && (
                  <span className="shrink-0 text-xs text-success tabular-nums">{step.worth}</span>
                )}
              </label>
              {step.idle && (
                <button
                  type="button"
                  className={textActionClassName()}
                  aria-pressed={expected}
                  onClick={() => setExpected(!expected)}
                >
                  {expected ? 'Unmark' : 'Mark as expected'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {colony.forecast && <Forecast lines={colony.forecast} />}
      {colony.quiet && <p className="text-xs text-text-dim">{colony.quiet}</p>}
      <Facts facts={colony.facts} />
      <p className="text-[0.6875rem] text-text-dim">
        From when you last opened it in game, 1 h ago. It holds if nothing was moved since.
      </p>
      {colony.office && (
        <div className="space-y-1">
          <h4 className="text-xs font-semibold">In the customs office</h4>
          {colony.office.map((line) => (
            <p key={line.typeId} className="flex items-center gap-2 text-xs">
              <TypeIcon typeId={line.typeId} size={32} width={20} height={20} />
              {line.name}
              <span className="text-text-dim tabular-nums">{`${line.units} units, ${line.m3} m³`}</span>
            </p>
          ))}
        </div>
      )}
      <span className="flex flex-wrap items-center gap-2">
        {colony.pilot ? (
          <Button size="sm" onClick={() => setSwitched(true)}>
            {switched ? `Switched to ${colony.pilot.name}` : `Switch to ${colony.pilot.name}`}
          </Button>
        ) : (
          <>
            <Button size="sm" onClick={onPlan}>
              What else could it make?
            </Button>
            <Button size="sm" onClick={() => onMap(colony.productId)}>
              How is it made?
            </Button>
          </>
        )}
        <MoreMenu colony={colony} />
      </span>
    </div>
  );
}

function ColonyRow({
  colony,
  open,
  showPilot,
  scenario,
  onToggle,
  onPlan,
  onMap,
}: {
  colony: SampleColony;
  scenario: Scenario | null;
  showPilot: boolean;
  open: boolean;
  onToggle: () => void;
  onPlan: () => void;
  onMap: (typeId: number) => void;
}) {
  const priced = usePriced();
  const quiet = colony.group === 'running';
  const pilot = colony.pilot ?? ME;
  return (
    <OpenRow
      name={colony.name}
      open={open}
      onToggle={onToggle}
      className={quiet ? 'min-h-10 py-1' : 'min-h-14 py-2'}
      detail={<ColonyDetail colony={colony} scenario={scenario} onPlan={onPlan} onMap={onMap} />}
    >
      {showPilot && (
        <img
          src={samplePortraitDataUri(pilot.name)}
          alt=""
          className={cx(characterAvatarBoxClassName('sm'), 'border-line max-md:hidden')}
        />
      )}
      <span className="flex w-10 shrink-0 justify-center">
        <PlanetImage type={colony.type} size={quiet ? 24 : 40} />
      </span>
      <span className={ROW_GRID}>
        <span className="order-1 min-w-0">
          <span className="text-sm font-semibold text-accent">{colony.name}</span>
          <span className="ml-2 text-xs text-text-dim">{colony.product}</span>
          {showPilot && <span className="block text-xs">{pilot.name}</span>}
        </span>
        <span className={cx(WHEN_CELL, WHEN_TONE[colony.whenTone])}>
          {colony.when}
          {colony.at && <span className="text-text-dim">{` · ${colony.at}`}</span>}
        </span>
        <span
          className={cx(TODO_CELL, colony.todo ? 'text-sm text-text' : 'text-xs text-text-dim')}
        >
          {colony.todo ?? colony.note}
        </span>
        <span className={cx(FIGURE_CELL, 'text-success')}>{priced && colony.worth}</span>
      </span>
    </OpenRow>
  );
}

function SupplyRun({ scenario, inset }: { scenario: Scenario; inset: boolean }) {
  const { days, setDays, factories, inputsADay, inputVolume } = scenario;
  const { copied, flash } = useCopyFeedback<'ok' | 'failed'>(2000);
  const copy = () =>
    writeToClipboard(multibuyText([{ name: 'Electrolytes', quantity: inputsADay * days }])).then(
      () => flash('ok'),
      () => flash('failed')
    );
  return (
    <Panel
      title="Factory supply run"
      meta={factories > 1 ? 'With the second Coolant factory' : undefined}
      padded={false}
      actions={
        <span className="flex items-center gap-2">
          <NativeSelect
            size="sm"
            aria-label="Supply for"
            value={days}
            onChange={(event) => setDays(Number(event.target.value))}
          >
            <option value={1}>For 1 day</option>
            <option value={2}>For 2 days</option>
            <option value={3}>For 3 days</option>
          </NativeSelect>
          <IconButton
            size="sm"
            icon={copied === 'ok' ? <Icon.Done /> : <Icon.CopyToClipboard />}
            label="Copy Multibuy, to buy these instead"
            visibleLabel={
              copied === 'ok' ? 'Copied' : copied === 'failed' ? 'Copy failed' : 'Copy Multibuy'
            }
            onClick={() => void copy()}
          />
        </span>
      }
    >
      <div className="flex min-h-14 items-center gap-3 px-3 py-2">
        {inset && <span aria-hidden="true" className="w-7 shrink-0 max-md:hidden" />}
        <span className="flex w-10 shrink-0 justify-center">
          <TypeIcon typeId={2390} size={64} width={32} height={32} />
        </span>
        <span className={ROW_GRID}>
          <span className="order-1 text-sm font-semibold">Tanoo V → Tanoo I</span>
          <span className={cx(WHEN_CELL, 'text-text-dim')}>Inputs last 18 h · Wed 16:42</span>
          <span
            className={cx(TODO_CELL, 'text-sm')}
          >{`Move ${formatCount(inputsADay * days)} Electrolytes`}</span>
          <span
            className={cx(FIGURE_CELL, 'text-text-dim')}
          >{`${formatCount(inputVolume)} m³`}</span>
        </span>
        <span aria-hidden="true" className="w-4 shrink-0" />
      </div>
    </Panel>
  );
}

export function ColoniesView({
  colonies: own,
  altColonies,
  initialAlts = false,
  initialOpen = null,
  scenario,
  onPlan,
  onMap,
}: {
  colonies: readonly SampleColony[];
  altColonies: readonly SampleColony[];
  initialAlts?: boolean;
  initialOpen?: string | null;
  scenario: Scenario | null;
  onPlan: () => void;
  onMap: (typeId: number) => void;
}) {
  const [open, setOpen] = useState<string | null>(initialOpen);
  const [loaded, setLoaded] = useState(false);
  const priced = usePriced();
  const [showAlts, setShowAlts] = useState(initialAlts);
  const colonies = showAlts ? [...own, ...altColonies] : own;
  const due = colonies.filter((colony) => colony.group === 'now');
  const altsDue = due.filter((colony) => colony.pilot).length;
  const pilots = [...new Set(colonies.map((colony) => colony.pilot ?? ME))];
  const altPilots = new Set(due.flatMap((colony) => colony.pilot ?? [])).size;
  const ownDue = due.length - altsDue;
  const onAlts = `${altsDue} on ${altPilots === 1 ? 'an alt' : `${altPilots} alts`}`;
  const dueText =
    ownDue === 0
      ? `None of your own colonies need you now, but ${onAlts} do`
      : `${ownDue} colonies need you now${altsDue > 0 ? `, and ${onAlts}` : ''}`;
  const panel = (id: ColonyGroup, title: string) => {
    const rows = pilots.flatMap((pilot) =>
      colonies.filter((colony) => colony.group === id && (colony.pilot ?? ME) === pilot)
    );
    return (
      rows.length > 0 && (
        <Panel title={title} meta={rows.length} padded={false}>
          {rows.map((colony) => (
            <ColonyRow
              key={colony.id}
              colony={colony}
              scenario={scenario}
              showPilot={showAlts}
              open={open === colony.id}
              onToggle={() => setOpen(open === colony.id ? null : colony.id)}
              onPlan={onPlan}
              onMap={onMap}
            />
          ))}
        </Panel>
      )
    );
  };
  const fixes = colonies.filter((colony) => colony.group === 'worth');
  return (
    <>
      <Headline
        aside={
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className={cx('text-sm text-text-dim', !priced && 'hidden')}>
              Making <strong className="text-text">{due.length > 0 ? '5.7M' : '7.3M'}</strong>{' '}
              ISK/day
              {due.length > 0 && (
                <>
                  , <strong className="text-success">7.3M</strong> with everything here done
                </>
              )}
            </p>
            <FilterChip
              label="Show alts' colonies"
              count={altColonies.length}
              selected={showAlts}
              onToggle={() => setShowAlts(!showAlts)}
              size="sm"
            />
          </div>
        }
      >
        <h2 className="text-lg font-semibold">
          {due.length > 0 ? dueText : 'Nothing to do until tomorrow, 21:42 EVE'}
        </h2>
        {due.length + fixes.length > 0 && (
          <p className="text-xs text-text-dim">
            {showAlts
              ? 'About 12 minutes for your own, in one login'
              : 'About 12 minutes, in one login'}
          </p>
        )}
      </Headline>
      {panel('now', 'Do now')}
      {panel('worth', 'Quick wins')}
      {scenario && <SupplyRun scenario={scenario} inset={showAlts} />}
      {panel('running', 'Running')}
      {showAlts && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-text-dim">
          <span>
            Dace Imbri's planets aren't loaded yet. Switch to that pilot once to load them.
          </span>
          <Button size="sm" onClick={() => setLoaded(true)}>
            {loaded ? 'Switched to Dace Imbri' : 'Switch to Dace Imbri'}
          </Button>
        </div>
      )}
      <AlertOffer />
    </>
  );
}
