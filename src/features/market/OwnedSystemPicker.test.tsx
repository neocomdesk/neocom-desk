import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { OwnedSystemPicker } from './OwnedSystemPicker';

const SYSTEMS = [
  { id: 1, name: 'Efa', regionName: 'Catch' },
  { id: 2, name: 'Amarr', regionName: 'Domain' },
  { id: 3, name: 'Ashab', regionName: 'Domain' },
];

afterEach(cleanup);

describe('OwnedSystemPicker', () => {
  it('ticks a whole region from its heading', async () => {
    const onChange = vi.fn();
    render(<OwnedSystemPicker systems={SYSTEMS} selection={new Set([1])} onChange={onChange} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Systems for owned stock/ }));
    await user.click(await screen.findByRole('option', { name: 'Domain' }));
    expect(onChange).toHaveBeenCalledWith([1, 2, 3]);
  });

  it('finds a region’s systems by the region name', async () => {
    render(<OwnedSystemPicker systems={SYSTEMS} selection="all" onChange={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Systems for owned stock/ }));
    await user.type(await screen.findByRole('combobox'), 'domain');
    expect(screen.getByRole('option', { name: 'Ashab' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Efa' })).not.toBeInTheDocument();
  });
});
