import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { parseSurveyScan } from '@/engine/survey/parseScan';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { noteStartedHere } from './startedHere';
import { useCurrentSurveyId } from './surveyPref';

const { addSurveyScan, loadSurvey, setSurveyInfo, setSurveyTax, setSurveyScanIgnored } = vi.hoisted(
  () => ({
    addSurveyScan: vi.fn(),
    loadSurvey: vi.fn(),
    setSurveyInfo: vi.fn(),
    setSurveyTax: vi.fn(),
    setSurveyScanIgnored: vi.fn(),
  })
);
vi.mock('./surveyStore', async () => ({
  ...(await vi.importActual<object>('./surveyStore')),
  addSurveyScan,
  loadSurvey,
  setSurveyInfo,
  setSurveyTax,
  setSurveyScanIgnored,
}));
vi.mock('./submitterName', () => ({ submitterName: async () => null }));
vi.mock('./SurveyCharts', () => ({ SurveyCharts: () => <div data-testid="charts" /> }));

import { SurveyTab } from './SurveyTab';

const SCAN =
  'Clear Icicle\t25\t25,000 m3\t5,120,000.00 ISK\t28 km\nClear Icicle\t55\t55,000 m3\t11,300,000.00 ISK\t10 km';
const SHRUNK = 'Clear Icicle\t25\t25,000 m3\t5,120,000.00 ISK\t28 km';
const ID = 'abc123XYZ';
const EXPIRES = Date.UTC(2026, 9, 15);

function renderTab() {
  return render(
    <MemoryRouter>
      <SurveyTab tabBar={<div />} tabsId="t" />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  localStorage.clear();
  useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  await useCurrentSurveyId.getState().setValue(ID);
  setSurveyInfo.mockReset().mockResolvedValue(undefined);
  setSurveyTax.mockReset().mockResolvedValue(undefined);
  addSurveyScan.mockReset();
  loadSurvey.mockReset();
  addSurveyScan.mockResolvedValue(undefined);
  loadSurvey.mockResolvedValue({
    ok: true,
    ignored: new Set(),
    owner: null,
    expiresAt: EXPIRES,
    scans: [{ at: Date.UTC(2026, 9, 8, 18), rocks: parseSurveyScan(SCAN)! }],
  });
});

afterEach(cleanup);

async function openDetails() {
  fireEvent.click(await screen.findByRole('button', { name: 'Show additional information' }));
}

describe('SurveyTab for a visitor: details', () => {
  it('lets the device that started the survey set its details, with no account', async () => {
    noteStartedHere(ID);
    renderTab();
    await openDetails();
    const notes = await screen.findByLabelText('Notes (markdown supported)');
    fireEvent.change(notes, { target: { value: 'Dock at the Athanor' } });
    fireEvent.blur(notes);
    await waitFor(() =>
      expect(setSurveyInfo).toHaveBeenCalledWith({
        id: ID,
        expiresAt: EXPIRES,
        location: null,
        notes: 'Dock at the Athanor',
        characterId: undefined,
      })
    );
  });

  it('stores the moon tax once it has a name and a rate', async () => {
    noteStartedHere(ID);
    renderTab();
    await openDetails();
    fireEvent.change(await screen.findByLabelText('Moon tax Payee'), {
      target: { value: 'Bob Corp' },
    });
    const rate = screen.getByLabelText('Moon tax rate (%)');
    fireEvent.change(rate, { target: { value: '10' } });
    fireEvent.blur(rate);
    await waitFor(() =>
      expect(setSurveyTax).toHaveBeenCalledWith({
        id: ID,
        expiresAt: EXPIRES,
        name: 'Bob Corp',
        pct: 10,
        characterId: undefined,
      })
    );
    expect(setSurveyInfo).not.toHaveBeenCalled();
  });

  it('offers no editor to anyone else', async () => {
    renderTab();
    await screen.findByText('0% mined');
    expect(screen.queryByLabelText('Moon tax Payee')).toBeNull();
  });

  it('starts folded when this device just started the survey and no details are set', async () => {
    noteStartedHere(ID);
    renderTab();
    await screen.findByRole('button', { name: 'Show additional information' });
    expect(screen.queryByLabelText('Notes (markdown supported)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show additional information' }));
    expect(screen.getByLabelText('Notes (markdown supported)')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hide additional information' }));
    expect(screen.queryByLabelText('Notes (markdown supported)')).toBeNull();
  });

  it('starts open when the survey already has details', async () => {
    noteStartedHere(ID);
    loadSurvey.mockResolvedValue({
      ok: true,
      ignored: new Set(),
      owner: null,
      expiresAt: EXPIRES,
      info: { location: null, notes: 'Dock at the Athanor' },
      scans: [{ at: Date.UTC(2026, 9, 8, 18), rocks: parseSurveyScan(SCAN)! }],
    });
    renderTab();
    expect(await screen.findByLabelText('Notes (markdown supported)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide additional information' })).toBeTruthy();
  });
});

describe('SurveyTab on a shared link: owner and starter', () => {
  beforeEach(async () => {
    await db.characters.put({ characterId: 7, name: 'Shawn Dibble', ownerHash: 'h', addedAt: 1 });
    useActiveCharacter.setState({ activeCharacterId: 7, hydrated: true });
  });
  afterEach(async () => {
    await db.characters.clear();
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
  });

  const twoScans = (owner: string) => ({
    ok: true,
    owner,
    ignored: new Set<string>(),
    expiresAt: EXPIRES,
    scans: [
      { id: 's1', at: Date.UTC(2026, 9, 8, 18), rocks: parseSurveyScan(SCAN)! },
      { id: 's2', at: Date.UTC(2026, 9, 8, 19), rocks: parseSurveyScan(SHRUNK)! },
    ],
  });

  it('shows the details editor and lets the owner set a scan aside', async () => {
    loadSurvey.mockResolvedValue(twoScans('Shawn Dibble'));
    setSurveyScanIgnored.mockResolvedValue(undefined);
    renderTab();
    expect(await screen.findByLabelText('Notes (markdown supported)')).toBeTruthy();
    fireEvent.click(screen.getByText('2 scans', { selector: 'h2' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    await waitFor(() =>
      expect(setSurveyScanIgnored).toHaveBeenCalledWith({
        id: ID,
        expiresAt: EXPIRES,
        scanId: 's2',
        ignored: true,
        characterId: 7,
      })
    );
  });

  it('lets the device that started the survey set a scan aside with no account', async () => {
    useActiveCharacter.setState({ activeCharacterId: null, hydrated: true });
    noteStartedHere(ID);
    loadSurvey.mockResolvedValue(twoScans('Someone Else'));
    setSurveyScanIgnored.mockResolvedValue(undefined);
    renderTab();
    fireEvent.click(await screen.findByText('2 scans', { selector: 'h2' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    await waitFor(() =>
      expect(setSurveyScanIgnored).toHaveBeenCalledWith({
        id: ID,
        expiresAt: EXPIRES,
        scanId: 's2',
        ignored: true,
        characterId: undefined,
      })
    );
  });

  it('keeps that device in charge after signing in, before the survey names the pilot', async () => {
    noteStartedHere(ID);
    loadSurvey.mockResolvedValue(twoScans(null as unknown as string));
    setSurveyScanIgnored.mockResolvedValue(undefined);
    renderTab();
    await openDetails();
    expect(await screen.findByLabelText('Notes (markdown supported)')).toBeTruthy();
    fireEvent.click(screen.getByText('2 scans', { selector: 'h2' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    await waitFor(() =>
      expect(setSurveyScanIgnored).toHaveBeenCalledWith(expect.objectContaining({ characterId: 7 }))
    );
  });

  it("offers neither to a pilot who isn't the survey's owner", async () => {
    loadSurvey.mockResolvedValue(twoScans('Someone Else'));
    renderTab();
    await screen.findByText(/mined/);
    expect(screen.queryByLabelText('Notes (markdown supported)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
  });
});

describe('SurveyTab for a visitor', () => {
  it('adds a pasted scan to the survey in view with no login', async () => {
    render(
      <MemoryRouter
        initialEntries={[{ pathname: '/mining/survey', state: { surveyScanText: SHRUNK } }]}
      >
        <SurveyTab tabBar={<div />} tabsId="t" />
      </MemoryRouter>
    );
    await waitFor(() =>
      expect(addSurveyScan).toHaveBeenCalledWith({
        id: ID,
        text: SHRUNK,
        expiresAt: EXPIRES,
        by: null,
      })
    );
  });

  it('offers a paste box to start a survey when none is tracked', async () => {
    await useCurrentSurveyId.getState().setValue(null);
    renderTab();
    expect(await screen.findByRole('textbox')).toBeTruthy();
  });

  it('shows the details read-only', async () => {
    loadSurvey.mockResolvedValue({
      ok: true,
      ignored: new Set(),
      owner: null,
      expiresAt: EXPIRES,
      info: { location: null, notes: 'Dock at the Athanor' },
      scans: [{ at: Date.UTC(2026, 9, 8, 18), rocks: parseSurveyScan(SCAN)! }],
    });
    renderTab();
    expect(await screen.findByText('Dock at the Athanor')).toBeTruthy();
    expect(screen.queryByLabelText('Notes (markdown supported)')).toBeNull();
  });
});
