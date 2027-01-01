import { beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { useUpdateStatus } from '@/app/updateAvailable';
import { SettingsIndex, SettingsNav } from './SettingsNav';
import { useStorageAtRisk } from './storageAtRisk';
import type { SettingsGroup } from './sections';

const GROUPS: readonly SettingsGroup[] = [
  { id: 'account', labelKey: 'settings.groups.account', sections: ['app'] },
];

beforeEach(() => {
  useStorageAtRisk.setState({ atRisk: false });
  useUpdateStatus.setState({ status: 'unknown' });
});

describe('Offline data attention dot', () => {
  it('shows one dot naming both reasons when an update also waits', () => {
    useStorageAtRisk.setState({ atRisk: true });
    useUpdateStatus.setState({ status: 'available' });
    render(
      <MemoryRouter>
        <SettingsNav groups={GROUPS} value="app" />
      </MemoryRouter>
    );
    expect(screen.getAllByRole('img')).toHaveLength(1);
    expect(
      screen.getByRole('img', { name: 'Update available, data not protected' })
    ).toBeInTheDocument();
  });

  it('marks the rail entry while the installed app is unprotected, and clears', () => {
    useStorageAtRisk.setState({ atRisk: true });
    render(
      <MemoryRouter>
        <SettingsNav groups={GROUPS} value="app" />
      </MemoryRouter>
    );
    expect(screen.getByRole('img', { name: 'Data not protected' })).toBeInTheDocument();
    act(() => useStorageAtRisk.setState({ atRisk: false }));
    expect(screen.queryByRole('img', { name: 'Data not protected' })).not.toBeInTheDocument();
  });

  it('marks the phone index row too', () => {
    useStorageAtRisk.setState({ atRisk: true });
    render(
      <MemoryRouter>
        <SettingsIndex groups={GROUPS} summaries={{}} />
      </MemoryRouter>
    );
    expect(screen.getByRole('img', { name: 'Data not protected' })).toBeInTheDocument();
  });

  it('shows nothing when storage is not at risk', () => {
    render(
      <MemoryRouter>
        <SettingsNav groups={GROUPS} value="app" />
      </MemoryRouter>
    );
    expect(screen.queryByRole('img', { name: 'Data not protected' })).not.toBeInTheDocument();
  });
});
