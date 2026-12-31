import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import type { MakeOrBuy } from '@/engine/industry/makeOrBuy';
import { useActiveCharacter } from '@/stores/activeCharacter';
import { MakeOrBuyMarker } from './MakeOrBuyMarker';

const loadColonyMakers = vi.hoisted(() => vi.fn());
vi.mock('@/features/pi/colonyMakers', () => ({ loadColonyMakers }));

const OXYGEN = 3683;
const advice = (method: MakeOrBuy['method']): MakeOrBuy => ({
  method,
  verdict: 'build',
  makeUnitPrice: 1,
  buyUnitPrice: 2,
  savings: 1,
  me: null,
  blueprintCost: 0,
});

async function openTooltip(method: MakeOrBuy['method']) {
  render(<MakeOrBuyMarker typeID={OXYGEN} advice={advice(method)} remaining={10} />);
  await userEvent.hover(screen.getByRole('img'));
  await screen.findByRole('tooltip');
}

beforeEach(() => {
  useActiveCharacter.setState({ activeCharacterId: 90, hydrated: true });
  loadColonyMakers.mockReset();
  loadColonyMakers.mockResolvedValue(
    new Map([
      [
        OXYGEN,
        [
          { planetId: 1, planetName: 'Efa III', owner: null },
          { planetId: 2, planetName: null, owner: 'Alt Pilot' },
        ],
      ],
    ])
  );
});

describe('MakeOrBuyMarker on a planetary row', () => {
  it('names the colonies that make the product', async () => {
    await openTooltip('planetary');
    expect(
      (await screen.findAllByText('Your colonies make this: Efa III and Planet #2 (Alt Pilot)'))[0]
    ).toBeInTheDocument();
  });

  it('asks for no colony data on a manufactured row', async () => {
    await openTooltip('manufacturing');
    expect(loadColonyMakers).not.toHaveBeenCalled();
  });
});
