import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { buildAppraisal } from '@/engine/market/appraisal';
import { ZERO_STANDINGS } from '@/engine/market/standings';
import { encodeFittingShare } from '@/engine/fittings/fittingShare';
import { fittingToShareInput } from '@/engine/fittings/shareMapper';
import type { Fitting } from '@/engine/fittings/types';
import { TRADE_HUBS } from '@/market/hubs';
import { db } from '@/db';
import { configureClipboard } from '@/lib/clipboard';
import { stubViewport } from '@/test/viewport';
import { seedGrant } from '@/test/seed';
import { DESKTOP_QUERY } from '@/lib/useIsDesktop';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { ESI_REGISTRY } from '@/esi/registry';
import { AppraisalPanel } from './AppraisalPanel';
import { DEFAULT_APPRAISAL_OWNED_PREF, useAppraisalOwnedPref } from './appraisalOwnedPref';
import { useAppraisalFitPicks } from './appraisalFitPicks';
import { useRecentAppraisals } from './appraisalRecent';
import { useHaulingCargo } from './haulingCargo';
import { fakeItemActions, FakeItemActions } from './__fixtures__/itemActions';
import type { AppraisalController } from './useAppraisal';
import type { AppraisalOutcome } from './appraisalData';

const loadAllCharactersAssets = vi.hoisted(() => vi.fn());
vi.mock('@/features/assets/assets', () => ({ loadAllCharactersAssets }));
vi.mock('./haulingDemand', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./haulingDemand')>()),
  useHaulingDemand: () => ({ demand: null, settled: true }),
}));
vi.mock('@/sde/loadSde', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/sde/loadSde')>()),
  loadTypes: async () => ({
    '621': { name: 'Caracal' },
    '620': { name: 'Osprey' },
    '2048': { name: 'Damage Control II' },
  }),
}));

const TEXT = 'Caracal\t2\nDamage Control II\t12\nOsprey\t3';

const fit = (shipTypeId: number, modules: number): Fitting => ({
  name: 'x',
  shipTypeId,
  modules: Array.from({ length: modules }, (_, slotIndex) => ({
    slot: 'low' as const,
    slotIndex,
    typeId: 2048,
    state: 'online' as const,
  })),
  drones: [],
  cargo: [],
});

const item = (typeId: number, name: string, quantity: number, sell: number) => ({
  typeId,
  name,
  quantity,
  buy: sell,
  sell,
  unitVolume: 1,
});

const OUTCOME: AppraisalOutcome = {
  appraisal: buildAppraisal(
    [
      item(621, 'Caracal', 2, 0),
      item(2048, 'Damage Control II', 12, 100),
      item(620, 'Osprey', 3, 0),
    ],
    100
  ),
  unmatched: [],
  implantBonusPct: 0,
  refinesOreOrIce: false,
  accountingLevel: null,
  brokerRelationsLevel: null,
  pricesUnreachable: false,
};

function controller(overrides: Partial<AppraisalController>): AppraisalController {
  const live = { checking: false, done: 0, total: 0, failed: 0, checkedAt: null };
  return {
    text: TEXT,
    setText: vi.fn(),
    appraiseText: vi.fn(),
    submitted: TEXT,
    quantityColumn: null,
    chooseQuantityColumn: vi.fn(),
    result: OUTCOME,
    compare: null,
    loading: false,
    failed: false,
    canAppraise: true,
    appraise: vi.fn(),
    clear: vi.fn(),
    refresh: vi.fn(),
    live,
    compareLive: live,
    setCompareOpen: vi.fn(),
    settleLive: vi.fn(async () => null),
    ...overrides,
  };
}

function renderPanel(overrides: Partial<AppraisalController> = {}) {
  const value = controller(overrides);
  render(
    <MemoryRouter>
      <FakeItemActions actions={fakeItemActions()}>
        <AppraisalPanel
          source="fittings"
          controller={value}
          pricePercent={100}
          onPricePercentChange={vi.fn()}
          hub={TRADE_HUBS[0]}
          onHubChange={vi.fn()}
          onHubPicked={vi.fn()}
          standing={ZERO_STANDINGS}
          characterId={1}
        />
      </FakeItemActions>
    </MemoryRouter>
  );
  return value;
}

function ownDamageControls(quantity: number) {
  loadAllCharactersAssets.mockResolvedValue({
    entries: [
      {
        characterId: 1,
        name: 'A',
        truncated: false,
        assets: [
          {
            item_id: 1,
            type_id: 2048,
            quantity,
            location_id: TRADE_HUBS[0].stationId,
            location_type: 'station',
            location_flag: 'Hangar',
          },
        ],
      },
    ],
    skipped: [],
  });
  useAppraisalOwnedPref.setState({
    value: { ...DEFAULT_APPRAISAL_OWNED_PREF, enabled: true, systems: 'all' },
    hydrated: true,
  });
}

let written: string[];

beforeEach(async () => {
  stubViewport(DESKTOP_QUERY);
  written = [];
  configureClipboard(async (text) => {
    written.push(text);
  });
  useActiveCharacter.setState({ activeCharacterId: 1, hydrated: true });
  await seedGrant(1, [ESI_REGISTRY.getCharacterAssets.scope]);
  await db.fittings.clear();
  for (const [id, fitting] of [
    ['a', fit(621, 3)],
    ['b', fit(620, 2)],
  ] as const) {
    const encoded = await encodeFittingShare(fittingToShareInput(fitting));
    if (!encoded.ok) throw new Error(encoded.reason);
    const record = { id, characterId: 1, name: `Fit ${id}`, code: encoded.payload, updatedAt: 1 };
    await db.fittings.put(record);
  }
  useAppraisalOwnedPref.setState({ value: DEFAULT_APPRAISAL_OWNED_PREF, hydrated: true });
  useRecentAppraisals.setState({ value: [], hydrated: true });
  useHaulingCargo.setState({ value: null, hydrated: true });
  useAppraisalFitPicks.setState({
    value: {
      '1': [
        { id: 'a', name: 'Fit a', count: 2 },
        { id: 'b', name: 'Fit b', count: 3 },
      ],
    },
    hydrated: true,
  });
});

async function toBuy() {
  const heading = await screen.findByRole('heading', { name: 'To buy' });
  return within(heading.closest('section')!);
}

const copy = () => screen.getByRole('button', { name: 'Copy multibuy' });

describe('AppraisalPanel — From my Fittings (issue #4550)', () => {
  it('appraises the merged gross list of every picked hull', async () => {
    const value = renderPanel({ result: null, submitted: '' });
    const appraise = await screen.findByRole('button', { name: 'Appraise' });
    await waitFor(() => expect(appraise).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(appraise);
    expect(value.appraiseText).toHaveBeenCalledWith(TEXT);
  });

  it('subtracts owned stock once from the estimate and the multibuy', async () => {
    ownDamageControls(5);
    renderPanel();
    expect(await (await toBuy()).findByText('700 ISK')).toBeInTheDocument();
    await userEvent.click(copy());
    await waitFor(() => expect(written).toHaveLength(1));
    expect(written[0]).toContain('Damage Control II\t7');
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });

  it('prices the full list with Minus owned off', async () => {
    renderPanel();
    expect(await (await toBuy()).findByText('1,200 ISK')).toBeInTheDocument();
  });

  it('drops a fully covered module from the multibuy', async () => {
    ownDamageControls(12);
    renderPanel();
    await (await toBuy()).findByText('0 ISK');
    await userEvent.click(copy());
    await waitFor(() => expect(written).toHaveLength(1));
    expect(written[0]).not.toContain('Damage Control II');
  });

  it('holds the copy once a hull count no longer matches the appraisal', async () => {
    renderPanel();
    await userEvent.click(await screen.findByRole('button', { name: 'One more Fit a' }));
    expect(await screen.findByText(/Appraise again\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy multibuy' })).not.toBeInTheDocument();
  });

  it('holds the copy while an appraised hull count is invalid', async () => {
    renderPanel();
    await (await toBuy()).findByText('1,200 ISK');
    await userEvent.clear(screen.getByRole('textbox', { name: 'Hulls of Fit a' }));
    expect(await screen.findByText(/Appraise again\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy multibuy' })).not.toBeInTheDocument();
  });

  it('never offers the copy when owned stock could not be read', async () => {
    ownDamageControls(5);
    loadAllCharactersAssets.mockResolvedValue({
      entries: [],
      skipped: [{ characterId: 1, name: 'A' }],
    });
    renderPanel();
    expect(
      await (await toBuy()).findByRole('button', { name: 'Show the full list' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy multibuy' })).not.toBeInTheDocument();
  });

  it('asks for the full list explicitly when assets cannot be read', async () => {
    await db.tokens.clear();
    await seedGrant(1, []);
    useAppraisalOwnedPref.setState({
      value: { ...DEFAULT_APPRAISAL_OWNED_PREF, enabled: true },
      hydrated: true,
    });
    renderPanel();
    const list = await toBuy();
    expect(await list.findByRole('button', { name: 'Show the full list' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copy multibuy' })).not.toBeInTheDocument();
  });

  it('adds a hull on each repeated pick and leaves out a row at zero', async () => {
    const value = renderPanel({ result: null, submitted: '' });
    await userEvent.click(await screen.findByRole('button', { name: 'Add Fit a' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add Fit a' }));
    expect(screen.getByRole('textbox', { name: 'Hulls of Fit a' })).toHaveValue('4');
    const other = screen.getByRole('textbox', { name: 'Hulls of Fit b' });
    await userEvent.clear(other);
    await userEvent.type(other, '0');
    const appraise = screen.getByRole('button', { name: 'Appraise' });
    await waitFor(() => expect(appraise).not.toHaveAttribute('aria-disabled'));
    await userEvent.click(appraise);
    const sent = vi.mocked(value.appraiseText).mock.calls[0]![0];
    expect(sent).toContain('Damage Control II\t12');
    expect(useAppraisalFitPicks.getState().value['1']?.[1]?.count).toBe(0);
  });

  it('holds the copy once a picked Fitting is edited in the library', async () => {
    renderPanel();
    await (await toBuy()).findByText('1,200 ISK');
    const encoded = await encodeFittingShare(fittingToShareInput(fit(621, 1)));
    if (!encoded.ok) throw new Error(encoded.reason);
    await db.fittings.update('a', { code: encoded.payload });
    expect(await screen.findByText(/Appraise again\./)).toBeInTheDocument();
  });

  it('refuses to appraise a negative count or a deleted Fitting', async () => {
    renderPanel({ result: null, submitted: '' });
    const count = await screen.findByRole('textbox', { name: 'Hulls of Fit a' });
    await userEvent.clear(count);
    await userEvent.type(count, '-1');
    const appraise = screen.getByRole('button', { name: 'Appraise' });
    expect(appraise).toHaveAttribute('aria-disabled', 'true');
    await userEvent.clear(count);
    await userEvent.type(count, '1');
    await db.fittings.delete('b');
    expect(await screen.findByText(/This Fitting was deleted/)).toBeInTheDocument();
    expect(appraise).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Remove Fit b' }));
    await waitFor(() => expect(appraise).not.toHaveAttribute('aria-disabled'));
  });
});
