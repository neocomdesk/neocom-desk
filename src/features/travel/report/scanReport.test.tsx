import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import '@/i18n';
import { db } from '@/db';
import { summarizeKills, type KillRecord } from '@/engine/pilotList/killActivity';
import type { ReportPilot } from '@/engine/pilotList/localReport';
import { readDscanText } from '@/engine/pilotList/parsePilotPaste';
import { DAY_MS, HOUR_MS } from '@/lib/age';
import type { PilotListRow } from '../pilotListData';
import { resetScanReport, useScanReport } from './reportStore';

const mocks = vi.hoisted(() => ({
  localFails: 0,
  openKillmail: vi.fn(),
  readEsiFleet: vi.fn(),
  rows: new Map<string, unknown>(),
  characterId: null as number | null,
  location: null as number | null,
}));

vi.mock('@/features/character/location', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/character/location')>()),
  loadCharacterSolarSystemId: async () => mocks.location,
}));

vi.mock('./readEsiFleet', () => ({ readEsiFleet: mocks.readEsiFleet }));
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
    if (mocks.localFails > 0) {
      mocks.localFails -= 1;
      return Promise.reject(new Error('offline'));
    }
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
import { ScanReport } from './ScanReport';
import { WhoIsInLocal } from './WhoIsInLocal';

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
  mocks.readEsiFleet.mockReset().mockResolvedValue({ kind: 'none' });
  mocks.localFails = 0;
  vi.useRealTimers();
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
  });

  it('says what changed on a second D-Scan', async () => {
    show();
    paste(scan(SABRE, stiletto('-')));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('18 km'));
    expect(screen.queryByText('Since last paste:')).toBeNull();
    paste(scan(SABRE, stiletto('12 km')));
    expect(await screen.findByText(/Stiletto now on your grid\./)).toBeTruthy();
    expect(fact('Can pin you').textContent).toContain('12 km');
    const tinted = screen
      .getAllByRole('listitem')
      .filter((item) => item.className.includes('bg-accent/10'));
    expect(tinted.map((item) => item.textContent?.includes('Stiletto'))).toEqual([true]);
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

  it('keeps a new quiet pilot out of the fold', async () => {
    const names = know(...Array.from({ length: 20 }, (_, i) => pilot(`Pilot Number ${i}`, i < 7)));
    show();
    paste(names.join('\n'));
    await settled();
    await screen.findByRole('button', { name: /13 more pilots, rated Low or Quiet/ });
    paste([...names, ...know(pilot('Late Guest', false))].join('\n'));
    expect(await screen.findByText('New')).toBeTruthy();
    expect(screen.getByRole('button', { name: /13 more pilots, rated Low or Quiet/ })).toBeTruthy();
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
    fireEvent.click(
      await within(row as HTMLElement).findByRole('button', { name: /open the killmail/i })
    );
    expect(mocks.openKillmail).toHaveBeenCalledWith(77, { hash: 'abc' });
  });

  const JITA_PLANET = line(2016, 'Jita IV', 'Planet (Gas)', '2 AU');
  const jitaScan = () => [JITA_PLANET, SABRE].join('\n');

  async function inAmamake(localAgeMs = 0) {
    mocks.characterId = 1;
    mocks.location = 30002537;
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    const real = Date.now.bind(Date);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => real() - localAgeMs);
    paste(names.join('\n'));
    clock.mockRestore();
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    await settled();
    return names;
  }

  it('drops an older Local when a D-Scan proves another system', async () => {
    await inAmamake(45_000);
    paste(jitaScan());
    expect(await screen.findByRole('heading', { name: /Jita/ })).toBeTruthy();
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('Paste Local'));
  });

  it('keeps a Local pasted moments before the D-Scan that proves the system', async () => {
    await inAmamake();
    paste(jitaScan());
    expect(await screen.findByRole('heading', { name: /Jita/ })).toBeTruthy();
    await waitFor(async () =>
      expect((await db.settings.get('local.lastPaste'))?.value).toMatchObject({
        systemId: 30000142,
      })
    );
    expect(fact('Dangerous pilots').textContent).toContain('of 2');
  });

  async function localAfterJitaScan() {
    mocks.characterId = 1;
    mocks.location = 30002537;
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(jitaScan());
    expect(await screen.findByRole('heading', { name: /Jita/ })).toBeTruthy();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('of 2'));
    await settled();
  }

  it('keeps both when the location catches up with the D-Scan within 10 s', async () => {
    await localAfterJitaScan();
    expect(fact('Can pin you').textContent).toContain('18 km');
    mocks.location = 30000142;
    await act(() => vi.advanceTimersByTimeAsync(11_000));
    expect(fact('Can pin you').textContent).toContain('18 km');
    expect(fact('Dangerous pilots').textContent).toContain('of 2');
    vi.useRealTimers();
  });

  it('drops the older D-Scan when the location still differs after 10 s', async () => {
    await localAfterJitaScan();
    expect(fact('Can pin you').textContent).toContain('18 km');
    await act(() => vi.advanceTimersByTimeAsync(11_000));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('Paste D-Scan'));
    expect(fact('Dangerous pilots').textContent).toContain('of 2');
    vi.useRealTimers();
  });

  it('ignores a late location answer for a report that was cleared', async () => {
    await localAfterJitaScan();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await act(() => vi.advanceTimersByTimeAsync(11_000));
    expect(useScanReport.getState().local).toBeNull();
    expect(useScanReport.getState().scan).toBeNull();
    vi.useRealTimers();
  });

  it('still compares with the earlier D-Scan after leaving the page and returning', async () => {
    const view = show();
    paste(scan(SABRE, stiletto('-')));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('18 km'));
    paste(scan(SABRE, stiletto('12 km')));
    expect(await screen.findByText(/Stiletto now on your grid\./)).toBeTruthy();
    view.unmount();
    show();
    expect(await screen.findByText(/Stiletto now on your grid\./)).toBeTruthy();
  });

  it('does not compare a Local with one from another system', async () => {
    mocks.characterId = 1;
    mocks.location = 30002537;
    await db.settings.put({
      key: 'local.lastPaste',
      value: { v: 2, at: 1, systemId: 30000142, names: ['Vex Harrow', 'Gone Guy'] },
    });
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    await waitFor(async () =>
      expect((await db.settings.get('local.lastPaste'))?.value).toMatchObject({
        systemId: 30002537,
      })
    );
    expect(screen.queryByText('Since last paste:')).toBeNull();
  });

  it('compares with a Local list stored by an earlier version', async () => {
    await db.settings.put({ key: 'local.lastPaste', value: ['Vex Harrow', 'Gone Guy'] });
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    expect(await screen.findByText(/Gone Guy left/)).toBeTruthy();
  });

  it('keeps both halves when the system is unknown', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(SABRE + '\n' + stiletto('-'));
    paste(names.join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    expect(fact('Can pin you').textContent).toContain('18 km');
  });

  it('shows no Since line for an identical D-Scan', async () => {
    show();
    paste(scan(SABRE));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('18 km'));
    paste(scan(SABRE));
    await waitFor(() => expect(useScanReport.getState().scan?.previous).toBeTruthy());
    expect(screen.queryByText('Since last paste:')).toBeNull();
  });

  it('leaves a pasted fleet out of the counts and the comms line', async () => {
    mocks.characterId = 1;
    mocks.location = 30002537;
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
    expect(comms()).toContain('Stiletto');
    expect(fact('Can pin you').textContent).not.toContain('Sabre');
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

describe('facts the report must not get wrong', () => {
  it('retries an identical Local after a failure and shows no Since line meanwhile', async () => {
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(names.join('\n'));
    await settled();
    mocks.localFails = 1;
    paste([...names, 'Ibo Kes'].join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('?'));
    expect(screen.queryByText('Since last paste:')).toBeNull();
    paste([...names, 'Ibo Kes'].join('\n'));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
  });

  it('offers no comms line when it would hold nothing but the time', async () => {
    show();
    paste([line(2488, 'Warrior II', 'Warrior II', '17 km'), PLANET].join('\n'));
    await waitFor(() => expect(fact('Can pin you').textContent).toContain('0'));
    expect(screen.queryByTestId('comms-line')).toBeNull();
  });

  it("names a cyno field with the scan's own type name", async () => {
    show();
    paste(scan(line(21094, 'Beacon', 'Cynosural Field I', '30 km')));
    await waitFor(() => expect(fact('Can bring more').textContent).toContain('Cynosural Field I'));
    expect(document.body.textContent).not.toContain('#21094');
  });

  it('warns that an old D-Scan is old for a pilot with no Character too', async () => {
    const read = readDscanText(scan(SABRE));
    if (read === null) throw new Error('expected a D-Scan');
    const half = { id: 1, at: Date.now() - 3 * 60_000, system: null, previous: null };
    render(
      <MemoryRouter>
        <ScanReport
          report={{ local: null, scan: { ...half, paste: read }, latest: 'scan' }}
          audience="own"
        />
      </MemoryRouter>
    );
    expect((await screen.findAllByText('D-Scan is old, scan again')).length).toBeGreaterThan(0);
  });
});

describe('Who is in Local', () => {
  it('claims no one is dangerous only when every pilot was checked', () => {
    const entry = (name: string, checked: boolean): ReportPilot => ({
      name,
      threat: checked ? 'low' : null,
      checked,
      pending: false,
      corporationId: 1,
      corporationName: 'Coldwater',
      allianceId: null,
      allianceName: null,
      lastKillMs: null,
      kills: [],
      byDay: false,
    });
    const view = render(
      <MemoryRouter>
        <WhoIsInLocal pilots={[entry('a', true), entry('b', false)]} overflow={0} />
      </MemoryRouter>
    );
    expect(screen.queryByText('None dangerous')).toBeNull();
    view.rerender(
      <MemoryRouter>
        <WhoIsInLocal pilots={[entry('a', true)]} overflow={0} />
      </MemoryRouter>
    );
    expect(screen.getByText('None dangerous')).toBeTruthy();
  });
});

describe('the comms line and fleet controls', () => {
  it('after a Local with arrivals lists the grid, the count and who is new', async () => {
    const names = know(
      pilot('Vex Harrow', true),
      pilot('Ibo Kes', false),
      pilot('Dask Moreno', true)
    );
    show();
    paste(scan(SABRE, stiletto('-')));
    paste(names.slice(0, 2).join('\n'));
    await settled();
    paste(names.join('\n'));
    await waitFor(() => expect(comms()).toContain('New: Dask Moreno (dangerous).'));
    expect(comms()).toMatch(/Sabre 18 km\. Local 3, 2 dangerous\. New:/);
  });

  const gang = (...names: string[]) => ({
    kind: 'boss' as const,
    members: names.map((name) => ({ name, system: 'Amamake', shipTypeId: 11 })),
  });

  it('hides the fleet by itself when you are its boss, and shows it on request', async () => {
    mocks.characterId = 1;
    mocks.readEsiFleet.mockResolvedValue(gang('Vex Harrow'));
    const names = know(pilot('Vex Harrow', true), pilot('Ibo Kes', false));
    show();
    paste(scan(SABRE, stiletto('12 km')));
    paste(names.join('\n'));
    expect(await screen.findByText('1 pilot hidden')).toBeTruthy();
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('0 of 1'));
    expect(comms()).not.toContain('Sabre');
    fireEvent.click(screen.getByRole('button', { name: 'Show fleet' }));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('1 of 2'));
    fireEvent.click(screen.getByRole('button', { name: 'Hide fleet' }));
    await waitFor(() => expect(fact('Dangerous pilots').textContent).toContain('0 of 1'));
  });

  it('asks a fleet member to paste the fleet, and reads EVE once a minute at most', async () => {
    mocks.characterId = 1;
    mocks.readEsiFleet.mockResolvedValue({ kind: 'member' });
    show();
    paste(scan(SABRE));
    paste(scan(SABRE, stiletto('12 km')));
    expect(await screen.findByText('You\u2019re in a fleet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Paste names to hide them' })).toBeTruthy();
    expect(mocks.readEsiFleet).toHaveBeenCalledTimes(1);
  });

  it('warns when a copied fleet tree has closed squads and holds no ships', async () => {
    show();
    paste(scan(SABRE));
    fireEvent.click(await screen.findByRole('button', { name: 'Paste fleet to hide it' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Fleet members' }), {
      target: { value: '-Fleet (2)\n Vex Harrow\n    -Wing 1 (1)\n     (no commander)' },
    });
    expect(await screen.findByText(/1 pilot is not in this copy/, { selector: 'p' })).toBeTruthy();
    expect(screen.getByText(/only the names are hidden/, { selector: 'p' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide 1 pilot' })).toBeTruthy();
  });

  it('shows a pasted fleet again on request', async () => {
    show();
    paste(scan(SABRE));
    act(() => useScanReport.getState().setFleet([{ name: 'Vex', system: null, shipTypeId: null }]));
    fireEvent.click(await screen.findByRole('button', { name: 'Show fleet' }));
    expect(screen.getByRole('button', { name: 'Paste fleet to hide it' })).toBeTruthy();
  });
});
