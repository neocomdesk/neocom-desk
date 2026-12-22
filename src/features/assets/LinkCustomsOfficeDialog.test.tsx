import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { loadPlanetChoices, saveCustomsOfficeLink } from '@/features/pi/customsOfficeLinks';
import { LinkCustomsOfficeDialog } from './LinkCustomsOfficeDialog';

vi.mock('@/features/pi/customsOfficeLinks', () => ({
  loadPlanetChoices: vi.fn(),
  saveCustomsOfficeLink: vi.fn(async () => {}),
}));

const OFFICE = 1_090_000_000_103;
const choices = vi.mocked(loadPlanetChoices);
const save = vi.mocked(saveCustomsOfficeLink);
const onClose = vi.fn();

const show = (linkedPlanet: { planetId: number; name: string } | null = null) =>
  render(
    <LinkCustomsOfficeDialog
      locationId={OFFICE}
      linkedPlanet={linkedPlanet}
      ownerIds={[1]}
      stock={[{ typeId: 9848, units: 1200 }]}
      typeNames={new Map([[9848, 'Robotics']])}
      volumes={new Map()}
      onClose={onClose}
    />
  );

beforeEach(() => {
  vi.clearAllMocks();
  choices.mockResolvedValue({
    planets: [
      { planetId: 2, planetType: 'barren', name: 'Rens II' },
      { planetId: 4, planetType: 'gas', name: 'Rens IV' },
    ],
    incomplete: false,
  });
});

describe('LinkCustomsOfficeDialog', () => {
  it('links the picked planet', async () => {
    show();
    await userEvent.selectOptions(await screen.findByLabelText('Planet'), 'Rens IV · Gas');
    await userEvent.click(screen.getByRole('button', { name: 'Link' }));
    expect(save).toHaveBeenCalledWith(OFFICE, 4);
    expect(choices).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Unlink' })).not.toBeInTheDocument();
  });

  it('keeps a linked planet whose colony is gone, and unlinks it', async () => {
    show({ planetId: 9, name: 'Rens IX' });
    await waitFor(async () => expect(await screen.findByLabelText('Planet')).toHaveValue('9'));
    await userEvent.click(screen.getByRole('button', { name: 'Unlink' }));
    expect(save).toHaveBeenCalledWith(OFFICE, null);
  });

  it('never calls an unread colony list empty', async () => {
    choices.mockResolvedValue({ planets: [], incomplete: true });
    show();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText(/have no colonies/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Link' })).not.toBeInTheDocument();
  });
});
