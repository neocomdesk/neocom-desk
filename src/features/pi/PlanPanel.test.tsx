import { useEffect, useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import '@/i18n';
import type { Goal } from '@/engine/pi/goalTypes';
import { VISITOR_OWNER_ID } from '@/lib/visitorOwner';
import { ItemActionsProvider } from '@/features/market/ItemActionsProvider';
import { usePageItemActions } from '@/features/market/usePageItemActions';
import type { GoalPlannerSnapshot } from './goalPlannerSnapshot';
import type { PlanAdviceInput } from './planAdvice/types';
import { buildPlanAdvice, hubBooks } from './planAdviceModel';
import type { PlanAdviceState } from './usePlanAdvice';
import type { PiAdviceInputsState } from './usePiAdviceInputs';
import {
  AQUEOUS,
  COOLANT,
  GAS,
  HOST,
  NO_PRICES,
  ROBOTICS,
  SYSTEM,
  WATER,
  gas,
  host,
  planInput,
  type SampleColony,
} from './plan/planFixture.testutil';

const PILOT = 7;

let snapshots: GoalPlannerSnapshot[] = [];
let adviceState: PlanAdviceState = { status: 'loading' };
let inputsState: PiAdviceInputsState = { status: 'loading' };
const load = vi.fn(async () => snapshots.shift()!);
const writeColony = vi.fn(async () => {});
const writeSystem = vi.fn(async () => {});

const pickOrigin = vi.fn();
vi.mock('./goalPlannerSnapshot', () => ({ loadGoalPlannerSnapshot: () => load() }));
vi.mock('./usePlanAdvice', () => ({ usePlanAdvice: () => adviceState }));
vi.mock('./usePiAdviceInputs', () => ({ usePiAdviceInputs: () => inputsState }));
vi.mock('./useHubTradesPerDay', () => ({ useHubTradesPerDay: () => ({ trades: new Map() }) }));
vi.mock('./usePiPriceVsMedian', () => ({ usePiPriceVsMedian: () => new Map() }));
vi.mock('./useAccountPlan', () => ({ useAccountPlan: () => ({ plan: null, failed: false }) }));
vi.mock('./useChainEstimates', () => ({ useChainEstimates: () => () => null }));
vi.mock('./plan/useGoalJumps', () => ({ useGoalJumps: () => () => 3 }));
vi.mock('./plan/customsWrite', () => ({
  writeColonyCustoms: writeColony,
  writeSystemCustoms: writeSystem,
}));
vi.mock('./usePlanetFinder', () => ({
  FINDER_MAX_JUMPS: 12,
  useFinderOrigin: () => ({
    status: 'known',
    systemId: 30000142,
    name: 'Tanoo',
    security: 0.9,
    colonySystems: [{ systemId: SYSTEM, planets: 2 }],
    currentSystemId: 30002187,
    currentSystemName: 'Amarr',
    pick: pickOrigin,
  }),
  usePlanetFinder: () => ({
    status: 'ready',
    systems: [{ systemId: 30004759, name: 'Deep', jumps: 2, security: -0.4, planetCounts: {} }],
  }),
}));

const { PlanPanel } = await import('./PlanPanel');
const { usePlanPreference, usePlanTicks } = await import('./planTicksPref');
const { usePlannedFactories } = await import('./plannedFactory');

const snapshotOf = (
  input: PlanAdviceInput,
  over: Partial<GoalPlannerSnapshot> = {}
): GoalPlannerSnapshot =>
  ({
    ...input.snapshot,
    planetNames: new Map([
      [HOST, 'Tanoo I'],
      [GAS, 'Tanoo V'],
    ]),
    systemNames: new Map([[SYSTEM, 'Tanoo']]),
    fetchFailed: false,
    needsReauth: false,
    ...over,
  }) as unknown as GoalPlannerSnapshot;

function seed(
  colonies: readonly SampleColony[] = [host(), gas()],
  over: Partial<GoalPlannerSnapshot> = {}
) {
  const input = planInput(colonies);
  snapshots = [snapshotOf(input, over)];
  adviceState = {
    status: 'ready',
    advice: buildPlanAdvice(input),
    pricesFetchedAt: new Date(),
    hubName: 'Jita',
  };
  inputsState = { status: 'ready', input, prices: {} as never, hubName: 'Jita' };
}

function pricesDown(colonies?: readonly SampleColony[]) {
  seed(colonies);
  const input = planInput(colonies, { books: hubBooks(NO_PRICES, 5) });
  adviceState = { status: 'prices-failed', advice: buildPlanAdvice(input) };
  inputsState = { status: 'prices-failed', input };
}

const seen: { where: string; goals: Goal[]; off: number[] } = { where: '', goals: [], off: [] };

function Harness({ characterId, goals: first }: { characterId: number; goals: Goal[] }) {
  const [goals, setGoals] = useState(first);
  const [disabled, setDisabled] = useState<number[]>([]);
  const location = useLocation();
  useEffect(() => {
    Object.assign(seen, { where: `${location.search}${location.hash}`, goals, off: disabled });
  });
  return (
    <PlanPanel
      characterId={characterId}
      goals={goals}
      onGoalsChange={setGoals}
      disabled={disabled}
      priceLine={(openCustoms) => <button onClick={openCustoms}>price line</button>}
      onDisabledChange={setDisabled}
      seedingGoal={false}
    />
  );
}

function Actions({ children }: { children: ReactNode }) {
  return (
    <ItemActionsProvider page={usePageItemActions({ activeCharacterId: PILOT })}>
      {children}
    </ItemActionsProvider>
  );
}

const renderPlan = (url = '/plan', goals: Goal[] = [], characterId = PILOT) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Actions>
        <Harness characterId={characterId} goals={goals} />
      </Actions>
    </MemoryRouter>
  );

const coolant = (unitsPerDay = 240): Goal[] => [{ typeId: COOLANT, unitsPerDay }];
const waterOnly = host({ extracts: [AQUEOUS], makes: [[WATER, 6]], level: 4 });
const button = (name: RegExp | string) => screen.getByRole('button', { name });
const heading = (name: RegExp | string) => screen.findByRole('heading', { name });

beforeEach(async () => {
  load.mockClear();
  writeColony.mockClear();
  writeSystem.mockClear();
  Element.prototype.scrollIntoView = vi.fn();
  await usePlanTicks.getState().setValue([]);
  await usePlannedFactories.getState().setValue([]);
  await usePlanPreference.getState().setValue('isk');
  seed();
});

describe('the question picker', () => {
  it('opens on Improve my planets, and writes the pick to the URL without the old hash', async () => {
    renderPlan('/plan?fb.filter=p1#plan-tanoo-i');
    await userEvent.click(await screen.findByText('Best to build'));
    expect(await heading('Best for your planet types')).toBeInTheDocument();
    expect(seen.where).toContain('q=find-best');
    expect(seen.where).toContain('fb.filter=p1');
    expect(seen.where).not.toContain('#');
  });

  it('leaves a linked colony or panel for the question already in the URL', async () => {
    renderPlan('/plan?q=find-best#plan-tanoo-i');
    await heading(/worth/);
    await userEvent.click(screen.getByText('Best to build'));
    expect(await heading('Best for your planet types')).toBeInTheDocument();
    expect(seen.where).not.toContain('#');
  });

  it.each([
    ['?q=make-more', /worth/],
    ['?q=find-best', 'Best for your planet types'],
    ['?q=product', 'Can my planets make this?'],
    ['?q=find-best#customs', 'Can my planets make this?'],
    ['?q=find-best#plan-tanoo-i', /worth/],
  ])('an old link %s still opens its question', async (search, title) => {
    renderPlan(`/plan${search}`);
    expect(await heading(title)).toBeInTheDocument();
  });

  it('opens a goal link on Make a product', async () => {
    renderPlan('/plan', coolant());
    expect(await heading('Can my planets make this?')).toBeInTheDocument();
  });
});

describe('Improve my planets', () => {
  beforeEach(() => seed([waterOnly, gas()]));

  it('names the change in the row, and ticks save and count up', async () => {
    renderPlan();
    const row = await screen.findByRole('button', { name: /^Tanoo I .* to .*\+.*\/day/ });
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Make room')).toBeInTheDocument();
    expect(screen.getByText(/^0 of \d+ done$/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('checkbox')[0]);
    expect(await screen.findByText(/^1 of \d+ done$/)).toBeInTheDocument();
    expect(usePlanTicks.getState().value).toHaveLength(1);
  });

  it('opens and focuses the linked colony', async () => {
    renderPlan('/plan#plan-tanoo-i');
    const row = await screen.findByRole('button', { name: /^Tanoo I .* to / });
    await waitFor(() => expect(row).toHaveAttribute('aria-expanded', 'true'));
    expect(row).toHaveFocus();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('opens Leave as they are for a link to a colony that stays, with the reason', async () => {
    seed([host({ noDetail: true }), gas()]);
    renderPlan('/plan#plan-tanoo-i');
    const kept = await screen.findByRole('button', { name: /^Leave as they are/ });
    expect(kept).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Buildings not loaded')).toBeInTheDocument();
  });

  it('links to Colonies for the Quick wins', async () => {
    seed([host({ expiresInHours: -3 }), gas()]);
    renderPlan();
    expect(await screen.findByRole('link', { name: 'Go to Colonies' })).toHaveAttribute(
      'href',
      '/planetary-industry/colonies'
    );
  });

  it('saves the Least hauling pick', async () => {
    renderPlan();
    await userEvent.click(await screen.findByText('Least hauling'));
    await waitFor(() => expect(usePlanPreference.getState().value).toBe('haul'));
  });
});

describe('Best to build', () => {
  it('shows five, then the rest, and keeps it in the URL', async () => {
    renderPlan('/plan?q=find-best');
    await heading('Best for your planet types');
    const rows = () => screen.getAllByRole('button', { name: /\/day$/, expanded: false });
    const five = rows().length;
    await userEvent.click(button('Show more products'));
    expect(seen.where).toContain('fb.mode=all');
    expect(rows().length).toBeGreaterThan(five);
    await userEvent.click(button('Show fewer'));
    expect(rows()).toHaveLength(five);
  });

  it('opens Show me how for a product', async () => {
    renderPlan('/plan?q=find-best');
    await heading('Best for your planet types');
    await userEvent.click(screen.getAllByRole('button', { name: /\/day$/, expanded: false })[0]);
    const mapLink = screen.getByRole('link', { name: 'See it on the Map' });
    const href = mapLink.getAttribute('href');
    expect(href).toMatch(/^\/planetary-industry\/map\?.*product=\d+/);
    await userEvent.click(button('Show me how'));
    const panel = await screen.findByRole('dialog', { name: /^How to make/ });
    expect(within(panel).getByText('2. Build this')).toBeInTheDocument();
    expect(within(panel).getByText('3. Keep it running')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'See it on the Map' })).toHaveAttribute(
      'href',
      href
    );
  });

  it('opens a planet type with systems nearby and the Skyhook note', async () => {
    renderPlan('/plan?q=find-best');
    await userEvent.click(await screen.findByRole('button', { name: /^Lava .*new product/ }));
    const panel = await screen.findByRole('dialog', { name: 'Add a Lava planet' });
    expect(within(panel).getByText('Deep')).toBeInTheDocument();
    expect(within(panel).getByText(/Skyhook/)).toBeInTheDocument();
    const origin = within(panel).getByRole('button', { name: /^Search from/ });
    await userEvent.click(origin);
    await userEvent.click(await screen.findByRole('button', { name: /^Amarr/ }));
    expect(pickOrigin).toHaveBeenLastCalledWith('current');
    await userEvent.click(origin);
    await userEvent.click(await screen.findByRole('button', { name: /^Tanoo 2 of your planets/ }));
    expect(pickOrigin).toHaveBeenLastCalledWith(SYSTEM);
    expect(within(panel).getByText(/it unlocks$/)).toBeInTheDocument();
  });

  it('works with no colonies', async () => {
    seed([]);
    renderPlan('/plan?q=make-more');
    expect(await screen.findByText('No colonies to plan with')).toBeInTheDocument();
    expect(screen.queryByText('price line')).not.toBeInTheDocument();
    await userEvent.click(button('See what is best to build'));
    expect(await heading('Best to build on one planet')).toBeInTheDocument();
    expect(screen.getByText('price line')).toBeInTheDocument();
  });
});

describe('Make a product', () => {
  it('offers one more factory, says what to send, and shares the tick', async () => {
    renderPlan('/plan', coolant());
    const fix = await screen.findByRole('checkbox', {
      name: /Add a second Coolant factory on Tanoo I .*Electrolytes from Tanoo V: 960 → 1,920 a day/,
    });
    expect(screen.getByText('120 of 240 a day')).toBeInTheDocument();
    await userEvent.click(fix);
    expect(await screen.findByText('240 of 240 a day')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Add a second Coolant/ })).toBeChecked();
    expect(usePlannedFactories.getState().value).toHaveLength(1);
  });

  it('names what is missing and offers the planet that has it', async () => {
    renderPlan('/plan', [{ typeId: ROBOTICS, unitsPerDay: 30 }]);
    await userEvent.click(await screen.findByRole('button', { name: /^What if I add a/ }));
    expect(await screen.findByRole('dialog', { name: /^Add a/ })).toBeInTheDocument();
  });

  it('says covered, and asks for an amount when there is none', async () => {
    renderPlan('/plan', coolant(100));
    expect(await screen.findByText('Covered by Tanoo I')).toBeInTheDocument();
    const box = screen.getByRole('textbox', { name: 'Coolant per day' });
    await userEvent.clear(box);
    await userEvent.type(box, '0');
    await userEvent.tab();
    expect(await screen.findByText('Set how many you want')).toBeInTheDocument();
  });

  it('labels its tables with what they rest on, and exports both', async () => {
    renderPlan('/plan', coolant());
    await userEvent.click(await screen.findByRole('button', { name: /^Hauling for Coolant/ }));
    await userEvent.click(button(/^Everything Coolant needs/));
    expect(screen.getAllByText('All planets running: 120 a day')).toHaveLength(2);
    const table = screen.getByRole('table', { name: 'Everything Coolant needs' });
    expect(within(table).getByText('Tanoo V')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See it on the Map' })).toHaveAttribute(
      'href',
      expect.stringContaining(`product=${COOLANT}`)
    );
    expect(within(table).getAllByRole('row').length).toBe(6);
    for (const name of [/Hauling for Coolant/, /Everything Coolant needs/]) {
      const menu = screen
        .getAllByRole('button', { name })
        .find((each) => each.getAttribute('aria-haspopup') === 'menu')!;
      await userEvent.click(menu);
      expect(await screen.findByRole('menuitem', { name: /CSV/ })).toBeInTheDocument();
      expect(screen.getByRole('menuitem', { name: /^Download Excel/ })).toBeInTheDocument();
      await userEvent.keyboard('{Escape}');
    }
  });

  it('adds a product from the dialog and removes it from the row menu', async () => {
    renderPlan('/plan?q=product');
    await userEvent.click(await screen.findByRole('button', { name: 'Add a product' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a product' });
    await userEvent.type(within(dialog).getByRole('searchbox'), 'coolant');
    await userEvent.click(within(dialog).getByRole('button', { name: /^Coolant/ }));
    await waitFor(() => expect(seen.goals.map((goal) => goal.typeId)).toEqual([COOLANT]));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: /More actions/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Remove Coolant' }));
    expect(seen.goals).toEqual([]);
  });

  it('drops a goal the planner cannot make', async () => {
    renderPlan('/plan', [...coolant(), { typeId: 34, unitsPerDay: 5 }]);
    await waitFor(() => expect(seen.goals).toEqual(coolant()));
  });
});

describe('planets and customs', () => {
  it('opens from #customs, and leaving a planet out survives the close', async () => {
    renderPlan('/plan#customs', coolant());
    const panel = await screen.findByRole('dialog', { name: 'Planets and customs' });
    expect(within(panel).getAllByRole('textbox')[0]).toHaveFocus();
    await userEvent.click(within(panel).getByRole('checkbox', { name: /^Tanoo V/ }));
    expect(seen.off).toEqual([GAS]);
    expect(within(panel).getByText('Left out of the plan')).toBeInTheDocument();
    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(seen.off).toEqual([GAS]);
    expect(
      screen.getByRole('button', { name: /^Planets and customs ?1 of 2/ })
    ).toBeInTheDocument();
  });

  it('saves a planet’s own rate and the rate for the system', async () => {
    renderPlan('/plan#customs', coolant());
    const panel = await screen.findByRole('dialog', { name: 'Planets and customs' });
    const own = within(panel).getByRole('textbox', { name: 'Customs for Tanoo I, percent' });
    await userEvent.type(own, '7');
    await userEvent.tab();
    expect(writeColony).toHaveBeenCalledWith(PILOT, HOST, 7);
    const system = within(panel).getByRole('textbox', {
      name: 'Customs for all of Tanoo, percent',
    });
    await userEvent.clear(system);
    await userEvent.type(system, '12');
    await userEvent.tab();
    expect(writeSystem).toHaveBeenCalledWith(PILOT, SYSTEM, 12);
  });

  it('says when the rate is assumed', async () => {
    seed([host({ system: 30004759 }), gas({ system: 30004759 })]);
    renderPlan('/plan', coolant());
    const section = await screen.findByRole('button', {
      name: /^Planets and customs.*assumed/,
    });
    await userEvent.click(section);
    expect(screen.getByText('Assumed')).toBeInTheDocument();
  });
});

describe('without prices', () => {
  it('says so where it ranks, and Make a product still works with no ISK', async () => {
    pricesDown();
    renderPlan('/plan?q=make-more', coolant());
    expect(await screen.findByText(/^Ranks by ISK, so it needs prices/)).toBeInTheDocument();
    expect(screen.getAllByText('Prices unavailable right now')[0]).toBeInTheDocument();
    await userEvent.click(screen.getByText('Make a product'));
    expect(await screen.findByText('120 of 240 a day')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: 'Your planets make 120 a day, 120 short of your goal.' })
    ).toBeInTheDocument();
    const fix = screen.getByRole('checkbox', { name: /Add a second Coolant/ });
    expect(fix.closest('label')).not.toHaveTextContent('/day');
    await userEvent.click(button(/^Hauling for Coolant/));
    expect(screen.getByRole('table', { name: 'Hauling for Coolant' })).toBeInTheDocument();
  });
});

describe('states', () => {
  it('asks a visitor to log in, in place of planning', async () => {
    seed([]);
    renderPlan('/plan?q=make-more', [], VISITOR_OWNER_ID);
    expect(await screen.findByText(/^Log in to plan with your own planets/)).toBeInTheDocument();
  });

  it('reads as unknown, not "no colonies", when a re-login is needed', async () => {
    seed([], { needsReauth: true });
    renderPlan('/plan?q=make-more');
    await screen.findByRole('button', { name: 'See what is best to build' });
    expect(screen.queryByText('No colonies to plan with')).not.toBeInTheDocument();
  });

  it('says the plan failed', async () => {
    adviceState = { status: 'error' };
    renderPlan();
    expect(await screen.findByText("Couldn't build the ranking")).toBeInTheDocument();
  });

  it('keeps the picker while it loads', async () => {
    adviceState = { status: 'loading' };
    renderPlan();
    expect(await screen.findByText('Best to build')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('moves focus to the result after a successful Retry', async () => {
    const [ok] = snapshots;
    snapshots = [{ ...ok, colonies: [], fetchFailed: true }, ok];
    renderPlan();
    expect(await screen.findByRole('alert')).toHaveTextContent(/ESI didn't answer/);
    await userEvent.click(button('Retry'));
    await heading(/worth/);
    await waitFor(() => expect(document.activeElement).not.toBe(document.body));
  });

  it('keeps Retry focused when the read fails again', async () => {
    const [ok] = snapshots;
    const bad = { ...ok, colonies: [], fetchFailed: true };
    snapshots = [bad, { ...bad }];
    renderPlan();
    await userEvent.click(await screen.findByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(button('Retry')).toHaveFocus());
  });
});
