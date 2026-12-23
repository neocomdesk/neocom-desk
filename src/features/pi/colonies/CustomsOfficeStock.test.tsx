import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { loadCharacterAssets } from '@/features/assets/assets';
import type { PiData } from '@/sde/types';
import {
  parseCustomsOfficeLinks,
  saveCustomsOfficeLink,
  useCustomsOfficeLinks,
} from '../customsOfficeLinks';
import { CustomsOfficeStock } from './CustomsOfficeStock';

vi.mock('@/features/assets/assets', () => ({ loadCharacterAssets: vi.fn() }));
vi.mock('@/features/character/typeNames', () => ({
  loadTypeNames: async () => new Map([[9848, 'Robotics']]),
  loadTypeVolumes: async () => new Map([[9848, 3]]),
}));

const pi = JSON.parse(
  readFileSync(resolve(process.cwd(), 'public/data/pi.json'), 'utf8')
) as PiData;
const OFFICE = 1_090_000_000_103;
const PLANET = 40009077;
const loadAssets = vi.mocked(loadCharacterAssets);

function answer(rows: { location_id: number; type_id: number; quantity: number }[] | null) {
  loadAssets.mockResolvedValue({ cached: rows && { data: rows } } as never);
}

const show = (planetId: number) =>
  render(
    <MemoryRouter>
      <CustomsOfficeStock characterId={1} planetId={planetId} pi={pi} />
    </MemoryRouter>
  );

beforeEach(async () => {
  loadAssets.mockReset();
  answer([{ location_id: OFFICE, type_id: 9848, quantity: 1200 }]);
  await saveCustomsOfficeLink(OFFICE, PLANET);
});

describe('CustomsOfficeStock', () => {
  it('lists the linked office on its own colony', async () => {
    show(PLANET);
    expect(await screen.findByText('Robotics')).toBeInTheDocument();
    expect(screen.getByText('1,200 units')).toBeInTheDocument();
    expect(screen.getByText('3,600 m³')).toBeInTheDocument();
    expect(loadAssets).toHaveBeenCalledTimes(1);
  });

  it('sizes a planetary good the item list leaves out', async () => {
    answer([{ location_id: OFFICE, type_id: 2390, quantity: 5400 }]);
    show(PLANET);
    expect(await screen.findByText('1,026 m³')).toBeInTheDocument();
  });

  it('shows nothing and reads no assets on another colony', () => {
    const { container } = show(40009080);
    expect(container).toBeEmptyDOMElement();
    expect(loadAssets).not.toHaveBeenCalled();
  });

  it('shows nothing once the office is empty', async () => {
    answer([]);
    const { container } = show(PLANET);
    await waitFor(() => expect(loadAssets).toHaveBeenCalled());
    await Promise.resolve();
    expect(container).toBeEmptyDOMElement();
  });

  it('says the read is partial instead of calling the office empty', async () => {
    loadAssets.mockResolvedValue({ cached: { data: [], truncated: true } } as never);
    show(PLANET);
    expect(await screen.findByText(/some stock may be missing/)).toBeInTheDocument();
  });

  it('says so when the assets could not be read', async () => {
    answer(null);
    show(PLANET);
    expect(await screen.findByText(/could not be read/)).toBeInTheDocument();
  });
});

describe('customs office links', () => {
  it('drops damaged entries', () => {
    expect(parseCustomsOfficeLinks({ [OFFICE]: PLANET, 5: 'x', y: 3 })).toEqual({
      [OFFICE]: PLANET,
    });
    expect(parseCustomsOfficeLinks('x')).toEqual({});
  });

  it('removes a link', async () => {
    await saveCustomsOfficeLink(OFFICE, null);
    expect(useCustomsOfficeLinks.getState().value).toEqual({});
  });
});
