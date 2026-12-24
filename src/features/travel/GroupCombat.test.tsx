import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { openKillmail } from '@/stores/entityInfoNavigator';
import { GroupCombat } from './GroupCombat';

vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () =>
    new Map([
      [12015, 'Muninn'],
      [22456, 'Sabre'],
    ]),
}));
vi.mock('@/sde/solarSystems', () => ({
  loadSolarSystemsById: async () => new Map([[30002537, { id: 30002537, name: 'Amamake' }]]),
}));
vi.mock('@/stores/entityInfoNavigator', async (original) => ({
  ...(await original<typeof import('@/stores/entityInfoNavigator')>()),
  openKillmail: vi.fn(),
}));

const hours = Array.from({ length: 168 }, (_, i) => (i === 20 ? 3 : 0));

describe('GroupCombat', () => {
  it('shows the months, ships with their common fit, and where they fight', async () => {
    render(
      <MemoryRouter>
        <GroupCombat
          groupId={98000001}
          memberIds={[]}
          read={{
            from: '2026-09-24',
            through: '2026-12-22',
            missing: [],
            report: {
              kills: [1412, 900],
              losses: [80, 95],
              ships: [
                [12015, 300, 40, [555, 31, 40]],
                [22456, 90, 2, null],
              ],
              systems: [[30002537, 220]],
              hours,
            },
          }}
        />
      </MemoryRouter>
    );
    expect(screen.getByText('1,412')).toBeTruthy();
    expect(screen.getByText('900 in the 30 days before')).toBeTruthy();
    const ships = screen.getByRole('region', { name: 'Ships used' });
    expect(await within(ships).findByText('Muninn')).toBeTruthy();
    expect(within(ships).getByText('31 of the latest 40 losses alike')).toBeTruthy();
    within(ships).getByRole('button', { name: 'Common fit' }).click();
    expect(openKillmail).toHaveBeenCalledWith(555);
    const where = screen.getByRole('region', { name: 'Where they fight' });
    expect(await within(where).findByText('Amamake')).toBeTruthy();
    expect(within(where).getByText('220 kills and losses')).toBeTruthy();
    expect(screen.getByText("When they're active")).toBeTruthy();
  });
});
