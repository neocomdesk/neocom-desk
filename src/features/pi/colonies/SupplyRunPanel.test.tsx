import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { configureClipboard } from '@/lib/clipboard';
import type { CharacterPlanetDetail } from '@/esi/endpoints';
import type { PiData } from '@/sde/types';
import { SupplyRunPanel, type SupplyColony } from './SupplyRunPanel';

const pi = {
  schematics: {
    '10': {
      schematicId: 1,
      cycleTime: 3600,
      volume: 1,
      inputs: [{ typeID: 2, name: 'Water', quantity: 200 }],
    },
  },
  raw: [{ typeID: 2, name: 'Water', volume: 0.5 }],
  infrastructure: { pinKindByTypeId: {} },
} as unknown as PiData;

const factory = {
  pins: [{ pin_id: 1, type_id: 2469, latitude: 0, longitude: 0, schematic_id: 1 }],
  links: [],
  routes: [],
} as CharacterPlanetDetail;

const colony = (key: string, detail: CharacterPlanetDetail | null): SupplyColony => ({
  key,
  characterName: 'Arden',
  planetName: `Planet ${key}`,
  detail,
  fetchedAt: new Date(0),
});

function renderPanel(colonies: SupplyColony[]) {
  return render(
    <MemoryRouter>
      <SupplyRunPanel colonies={colonies} pi={pi} haulDays={3} unread={[]} />
    </MemoryRouter>
  );
}

afterEach(() => configureClipboard(null));

describe('SupplyRunPanel', () => {
  it('renders nothing without an import-fed factory', () => {
    const { container } = renderPanel([colony('a', null)]);
    expect(container).toBeEmptyDOMElement();
  });

  it('blocks copy until a colony without details is cleared, then copies the combined load', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    configureClipboard(write);
    const user = userEvent.setup();
    renderPanel([colony('a', factory), colony('b', factory), colony('c', null)]);
    await user.click(screen.getByRole('button', { name: 'Factory supply run' }));
    const copy = screen.getByRole('button', { name: 'Copy Multibuy' });
    expect(copy).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('checkbox', { name: /Planet c/ }));
    await user.click(screen.getByRole('button', { name: 'Copy Multibuy' }));
    expect(write).toHaveBeenCalledWith('Water 28800');
  });
});
