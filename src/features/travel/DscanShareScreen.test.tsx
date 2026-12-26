import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { DEFAULT_TIME_FORMAT, useTimeFormat } from '@/lib/timeFormat';
import { formatTimestamp } from '@/lib/timestamp';
import { buildDscanSnapshot, parseDscanSnapshot } from '@/engine/pilotList/dscanSnapshot';
import { classifyPilotPaste } from '@/engine/pilotList/parsePilotPaste';

vi.mock('@/sde/loadSde', () => ({
  loadTypes: async () => ({
    '626': { name: 'Vexor', groupID: 26 },
    '23773': { name: 'Ragnarok', groupID: 30 },
    '1': { name: 'Drone', groupID: 100 },
  }),
  loadGroupCategories: async () => ({ '26': 6, '30': 6, '100': 18 }),
}));

import { DscanShareScreen } from './DscanShareScreen';
import { FleetBoard } from './FleetBoard';
import { loadShipData } from './report/shipData';

const EMPTY = {
  text: '',
  typeIds: [],
  rows: [],
  names: [],
  overflow: 0,
  scanAt: null,
  localAt: null,
  systemId: null,
};

const SCAN =
  '626\tA\tVexor\t1 km\n626\tB\tVexor\t2 km\n23773\tC\tRagnarok\t3 AU\n1\tD\tDrone\t1 km';

afterEach(() => {
  cleanup();
  process.env.TZ = originalTz;
  useTimeFormat.setState({ value: DEFAULT_TIME_FORMAT, hydrated: true });
});
const originalTz = process.env.TZ;

describe('Shared D-Scan', () => {
  it('rebuilds the same roles and ship list the sender saw', async () => {
    const sender = classifyPilotPaste(SCAN);
    if (sender?.kind !== 'dscan') throw new Error('expected a D-Scan');
    const built = buildDscanSnapshot({ scanText: SCAN, names: null });
    if (!built.ok) throw new Error('expected a snapshot');
    const scan = parseDscanSnapshot(JSON.parse(JSON.stringify(built.value)));
    if (scan === null) throw new Error('expected a scan');

    render(
      <MemoryRouter>
        <FleetBoard rows={sender.rows} ships={await loadShipData()} />
      </MemoryRouter>
    );
    const legend = () => screen.getByRole('button', { name: /Fleet by role/ }).textContent;
    const sent = legend();
    cleanup();

    render(
      <MemoryRouter>
        <DscanShareScreen
          state={{ status: 'ready', snapshot: scan }}
          expiresAt={Date.UTC(2026, 9, 15)}
        />
      </MemoryRouter>
    );
    await userEvent.click(await screen.findByRole('button', { name: /^Everything on D-Scan/ }));
    await screen.findByRole('button', { name: /Fleet by role/ });
    expect(legend()).toBe(sent);
    expect(screen.getByText(/Expires/)).toBeTruthy();
  });

  it("shows the expiry on the pilot's Time format clock", () => {
    process.env.TZ = 'Pacific/Auckland';
    useTimeFormat.setState({ value: 'eve', hydrated: true });
    const expiresAt = Date.UTC(2026, 9, 15, 23, 30);
    render(
      <MemoryRouter>
        <DscanShareScreen state={{ status: 'ready', snapshot: EMPTY }} expiresAt={expiresAt} />
      </MemoryRouter>
    );
    expect(screen.getByText(formatTimestamp(new Date(expiresAt), 'UTC'))).toBeInTheDocument();
  });

  it('offers a visitor with no Character a login, with permissions to choose first', async () => {
    render(
      <MemoryRouter>
        <DscanShareScreen
          state={{ status: 'invalid' }}
          expiresAt={Date.now()}
          openInApp={{ path: '/travel/pilot?share=abc' }}
        />
      </MemoryRouter>
    );
    expect(await screen.findByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Choose permissions' })).toBeTruthy();
    const banner = screen.getByRole('banner');
    expect(within(banner).getByRole('link', { name: 'Neocom Desk' })).toHaveAttribute('href', '/');
    expect(within(banner).getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(within(banner).getByRole('button', { name: 'Choose permissions' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open Neocom Desk' })).toHaveAttribute(
      'href',
      '/travel/pilot?share=abc'
    );
  });

  it('says so when the stored payload is not a readable scan', () => {
    render(
      <MemoryRouter>
        <DscanShareScreen state={{ status: 'invalid' }} expiresAt={Date.now()} />
      </MemoryRouter>
    );
    expect(screen.getByText("This link isn't valid")).toBeTruthy();
  });
});
