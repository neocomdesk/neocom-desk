import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { summarizeKills, type KillRecord } from '@/engine/pilotList/killActivity';
import { readDscanText } from '@/engine/pilotList/parsePilotPaste';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { PilotListRow } from '../pilotListData';
import { resetScanReport, useScanReport } from './reportStore';
import { shareSource } from './shareSource';

const mocks = vi.hoisted(() => ({
  openKillmail: vi.fn(),
  rows: new Map<string, unknown>(),
  characterId: null as number | null,
  location: null as number | null,
}));

vi.mock('@/features/route/currentSystem', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/route/currentSystem')>()),
  loadCurrentSystemId: async () => mocks.location,
}));

vi.mock('@/app/useGrantedScopes', () => ({
  useEndpointsGranted: () => true,
  useCharacterLacksEndpoints: () => false,
  useGrantedScopes: () => undefined,
}));
vi.mock('@/stores/activeCharacter', () => {
  const state = () => ({
    activeCharacterId: mocks.characterId,
    hydrated: true,
    hydrate: async () => {},
  });
  return {
    useActiveCharacter: Object.assign(
      (select: (value: ReturnType<typeof state>) => unknown) => select(state()),
      { getState: state, subscribe: () => () => {} }
    ),
  };
});
vi.mock('@/stores/entityInfoNavigator', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/stores/entityInfoNavigator')>()),
  openKillmail: mocks.openKillmail,
}));
vi.mock('@/sde/loadSde', () => {
  const types = {
    '11': { name: 'Sabre', groupID: 541 },
    '22': { name: 'Stiletto', groupID: 831 },
    '33': { name: 'Venture', groupID: 25 },
  };
  return {
    loadTypes: async () => types,
    loadGroupCategories: async () => ({ '541': 6, '831': 6, '25': 6 }),
  };
});
vi.mock('@/sde/solarSystems', () => {
  const systems = [
    { id: 30002537, name: 'Amamake', security: 0.4 },
    { id: 30000142, name: 'Jita', security: 0.9 },
  ];
  const byId = new Map(systems.map((system) => [system.id, system]));
  return {
    loadSolarSystemsByName: async () =>
      new Map(systems.map((system) => [system.name.toLowerCase(), system])),
    loadSolarSystemsById: async () => byId,
    lookupSolarSystem: async (id: number) => byId.get(id) ?? null,
  };
});
vi.mock('@/features/character/contactStandings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/character/contactStandings')>()),
  loadViewerStandings: () =>
    Promise.resolve({ index: new Map(), corporationId: null, allianceId: null }),
}));
vi.mock('@/features/character/typeNames', () => ({ loadTypeNames: async () => new Map() }));
vi.mock('../pilotListData', () => ({
  loadPilotList: (names: string[], { onRows }: { onRows: (rows: unknown[]) => void }) => {
    onRows(names.map((name) => mocks.rows.get(name)));
    return Promise.resolve();
  },
}));
vi.mock('../useHereSpace', () => ({
  useHereSpace: () => ({
    current: { systemId: null, source: null, pick: () => undefined, clearPick: () => undefined },
    space: 'lowsec',
  }),
}));

import { DscanShareScreen } from '../DscanShareScreen';
import { PilotLookupPanel } from '../PilotLookupPanel';

const TAB = String.fromCharCode(9);
const line = (typeId: number, name: string, type: string, distance: string) =>
  [typeId, name, type, distance].join(TAB);
const PLANET = line(2016, 'Amamake III', 'Planet (Barren)', '1.4 AU');
const scan = (...ships: string[]) => [PLANET, ...ships].join('\n');
const SABRE = line(11, 'Pointy', 'Sabre', '18 km');
const stiletto = (distance: string) => line(22, 'Zip', 'Stiletto', distance);

function pilot(name: string, dangerous: boolean, extra: Partial<KillRecord> = {}): PilotListRow {
  const kills: KillRecord[] = Array.from({ length: dangerous ? 30 : 0 }, (_, i) => ({
    timeMs: Date.now() - HOUR_MS - i * DAY_MS * 0.5,
    space: 'lowsec',
    systemId: 30002537,
    victimShipTypeId: 33,
    ownShipTypeId: 11,
    attackerCount: 1,
    ...extra,
  }));
  return {
    name,
    characterId: name.length,
    notFound: false,
    corporationId: dangerous ? 1 : 2,
    allianceId: null,
    corporationName: dangerous ? 'Red Tally' : 'Coldwater',
    allianceName: null,
    standing: null,
    corporationStanding: null,
    allianceStanding: null,
    ownOrganization: null,
    kills: { kind: 'ready', kills, summary: summarizeKills(kills, Date.now()) },
    extras: dangerous
      ? { kind: 'ready', dangerRatio: 80, killerRatio: 0.95, lossTimesMs: [] }
      : { kind: 'idle' },
  };
}

function know(...pilots: PilotListRow[]) {
  for (const row of pilots) mocks.rows.set(row.name, row);
  return pilots.map((row) => row.name);
}

function paste(text: string) {
  fireEvent.paste(screen.getByRole('combobox'), {
    clipboardData: { getData: () => text },
  });
}

const fact = (label: string) =>
  screen.getByText(label, { selector: 'dt' }).parentElement as HTMLElement;
const comms = () => screen.getByTestId('comms-line').textContent ?? '';

async function settled() {
  await waitFor(async () => expect(await db.settings.get('local.lastPaste')).toBeTruthy());
}

function show() {
  return render(
    <MemoryRouter>
      <PilotLookupPanel tabBar={null} tabsId="travel" />
    </MemoryRouter>
  );
}

beforeEach(async () => {
  await db.settings.clear();
  resetScanReport();
  mocks.rows.clear();
  mocks.openKillmail.mockReset();
  mocks.characterId = null;
  mocks.location = null;
});

describe('scan report on Pilot Lookup', () => {
  it('joins a Local paste and then a D-Scan paste into one report', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    expect(fact('Can pin you').textContent).toContain('Paste D-Scan');
    paste(scan(SABRE, stiletto('-')));
    expect(await screen.findByRole('heading', { name: /Amamake/ })).toBeTruthy();
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('18 km'));
    expect(comms()).toMatch(
      /^Amamake \d\d:\d\d EVE: Sabre 18 km\. On scan: Stiletto\. Local 2, 1 dangerous \(Red Tally\)\.$/
    );
    expect(screen.getByText(/1 on your grid, 1 elsewhere on scan/)).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include location' }));
    expect(comms()).toContain('Amamake, near III, ');
  });

  it('says what closed in on a second D-Scan', async () => {
    show();
    paste(scan(SABRE, stiletto('-')));
    await waitFor(() => expect(fact('Closing in').textContent).toContain('Needs a second scan'));
    paste(scan(SABRE, stiletto('12 km')));
    await waitFor(() => expect(fact('Closing in').textContent).toContain('Stiletto, now on grid'));
    expect(screen.getByText(/Stiletto now on your grid\./)).toBeTruthy();
    expect(fact('Can pin you').textContent).toContain('12 km');
  });

  it('says who joined and left on a second Local', async () => {
    const first = know(pilot('Vex Harrow', true), pilot('Mira Sol', true), pilot('Tam Orr', false));
    const second = [...first.slice(0, 2), ...know(pilot('Dask Mor', true))];
    show();
    paste(first.join('\n'));
    await settled();
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('2 of 3'));
    paste(second.join('\n'));
    expect(await screen.findByText(/Dask Mor \(dangerous\) joined\. Tam Orr left\./)).toBeTruthy();
    expect(comms()).toContain('New: Dask Mor (dangerous).');
  });

  it('folds the quiet pilots and sums up who is in a crowded Local', async () => {
    const names = know(...Array.from({ length: 40 }, (_, i) => pilot(`Pilot Number ${i}`, i < 7)));
    show();
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('7 of 40'));
    expect(fact('Dangerous pilots').textContent).toContain('All in Red Tally');
    expect(screen.getByText('Who is in Local')).toBeTruthy();
    expect(screen.getByRole('button', { name: /33 more pilots, rated Low or Quiet/ })).toBeTruthy();
  });

  it('shows no threat list when nothing on scan can do anything', async () => {
    show();
    paste(scan(line(33, 'Digger', 'Venture', '31 km')));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('None on scan'));
    expect(screen.queryByText(/^Threats/)).toBeNull();
    expect(screen.getByRole('button', { name: /Everything on D-Scan \(1\)/ })).toBeTruthy();
  });

  it('opens the killmail behind a pilot seen flying a hull on scan', async () => {
    const names = know(
      pilot('Vex Harrow', true, { killmailId: 77, hash: 'abc' }),
      pilot('Ibo Kes', false)
    );
    show();
    paste(names.join('\n'));
    paste(scan(SABRE));
    const row = (await screen.findByText('Can pin you', { selector: 'span' })).closest('li');
    fireEvent.click(within(row as HTMLElement).getByRole('button', { name: /Open the killmail/ }));
    expect(mocks.openKillmail).toHaveBeenCalledWith(77, { hash: 'abc' });
  });

  it('drops the old Local when a D-Scan comes from another system', async () => {
    mocks.characterId = 1;
    mocks.location = 30002537;
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    paste([line(2016, 'Jita IV', 'Planet (Gas)', '2 AU'), SABRE].join('\n'));
    expect(await screen.findByRole('heading', { name: /Jita/ })).toBeTruthy();
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('Paste Local'));
  });

  it('keeps both halves when the system is unknown', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(SABRE + '\n' + stiletto('-'));
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    expect(fact('Can pin you').textContent).toContain('18 km');
  });

  it('says No changes for an identical D-Scan', async () => {
    show();
    paste(scan(SABRE));
    await waitFor(() => expect(fact('Closing in').textContent).toContain('Needs a second scan'));
    paste(scan(SABRE));
    expect(await screen.findByText(/No changes/)).toBeTruthy();
  });

  it('leaves a pasted fleet out of the counts and out of a share', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    paste(scan(SABRE, stiletto('12 km')));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('12 km'));
    fireEvent.click(screen.getByRole('button', { name: 'Paste fleet to hide it' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Fleet members' }), {
      target: { value: ['Vex Harrow', 'Amamake', 'Sabre'].join(TAB) },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Hide 1 pilot' }));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('0 of 1'));
    expect(comms()).not.toContain('Sabre');
    const source = shareSource(useScanReport.getState(), useScanReport.getState().fleet);
    expect(source.names).toEqual(['Ibo Kes']);
    expect(source.scanText).not.toContain('Sabre');
    expect(source.scanText).toContain('Stiletto');
  });

  it('does not paste an earlier routed list again on Back', async () => {
    function Routed() {
      const navigate = useNavigate();
      const go = (ship: string) => navigate('/travel/pilot', { state: { pilotListText: ship } });
      return (
        <>
          <button type="button" onClick={() => go(scan(SABRE))}>
            first
          </button>
          <button type="button" onClick={() => go(scan(SABRE, stiletto('12 km')))}>
            second
          </button>
          <button type="button" onClick={() => navigate(-1)}>
            back
          </button>
        </>
      );
    }
    render(
      <MemoryRouter>
        <Routed />
        <PilotLookupPanel tabBar={null} tabsId="travel" />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: 'first' }));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('18 km'));
    fireEvent.click(screen.getByRole('button', { name: 'second' }));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('12 km'));
    const id = useScanReport.getState().scan?.id;
    fireEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(useScanReport.getState().scan?.id).toBe(id);
  });
});

describe('a shared scan report', () => {
  const shared = (names: string[], text: string) => {
    const read = readDscanText(text);
    return (
      <MemoryRouter>
        <DscanShareScreen
          state={{
            status: 'ready',
            snapshot: {
              text,
              typeIds: read?.typeIds ?? [],
              rows: read?.rows ?? [],
              names,
              overflow: 0,
              scanAt: null,
              localAt: null,
              systemId: null,
            },
          }}
          expiresAt={Date.now()}
        />
      </MemoryRouter>
    );
  };
  const report = () =>
    screen.getByRole('region', { name: 'Scan summary' }).parentElement?.textContent ?? '';

  it('shows both halves and claims nothing about the reader', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    render(shared(names, scan(SABRE)));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    await waitFor(() => expect(fact('Can pin').textContent).toContain('18 km'));
    expect(report()).not.toMatch(/\byour?\b/i);
  });

  it('says a missing half is not in the report, with no prompt to paste', async () => {
    render(shared([], scan(SABRE)));
    await waitFor(() =>
      expect(fact('Dangerous pilots').textContent).toContain('Not in this report')
    );
    expect(screen.queryByText('Add Local')).toBeNull();
    expect(report()).not.toMatch(/\byour?\b/i);
  });
});
