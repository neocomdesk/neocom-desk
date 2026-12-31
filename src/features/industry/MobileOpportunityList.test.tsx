import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { fakeItemActions, withItemActions } from '@/features/market/__fixtures__/itemActions';
import type { OpportunityRow } from './opportunities';
import { MobileOpportunityList } from './MobileOpportunityList';

const catalogEntry = {
  blueprintTypeID: 900,
  blueprint: {
    activity: 'manufacturing',
    skills: [],
    products: [{ typeID: 1000, quantity: 1 }],
  },
  productTypeID: 1000,
  productName: 'Widget Alpha',
  productNameLower: 'widget alpha',
};

const row = {
  candidate: {
    id: '91:1',
    characterId: 91,
    characterName: 'Pilot One',
    blueprint: { item_id: 1, type_id: 900, runs: -1 },
    catalogEntry,
  },
  result: {
    seconds: 60,
    materials: [],
    iskPerHour: null,
    marginPct: null,
    profit: null,
    totalCost: 0,
    revenue: null,
  },
  orderDepth: 'deep',
} as unknown as OpportunityRow;

describe('MobileOpportunityList', () => {
  it('the product name is a button that starts the plan once (keyboard reachable)', async () => {
    const user = userEvent.setup();
    const onStartPlan = vi.fn(() => Promise.resolve(false));
    render(
      withItemActions(
        <MobileOpportunityList
          rows={[row]}
          showCharacterColumn={false}
          selectedIds={new Set()}
          onToggleSelected={() => {}}
          onClearSelected={() => {}}
          onCompare={() => {}}
          onStartPlan={onStartPlan}
          onViewHistory={() => {}}
          skillGateFor={() => undefined}
          nameForSkill={(id) => String(id)}
          nameForCharacter={(id) => String(id)}
        />,
        fakeItemActions()
      ),
      { wrapper: MemoryRouter }
    );
    const name = screen.getByRole('button', { name: 'Widget Alpha' });
    name.focus();
    await user.keyboard('{Enter}');
    expect(onStartPlan).toHaveBeenCalledTimes(1);
    expect(onStartPlan).toHaveBeenCalledWith(
      catalogEntry,
      expect.objectContaining({
        candidate: expect.objectContaining({ catalogEntry: catalogEntry }),
      })
    );
  });

  it('sorts by profit over all runs, shows the run count, and blanks a row with no reaction location', async () => {
    const user = userEvent.setup();
    const priced = (id: number, name: string, runs: number, profit: number | null, extra = {}) =>
      ({
        ...row,
        candidate: {
          ...row.candidate,
          id: `91:${id}`,
          blueprint: { item_id: id, type_id: 900 + id, runs },
          catalogEntry: { ...catalogEntry, productName: name },
        },
        result: { ...row.result, profit },
        ...extra,
      }) as unknown as OpportunityRow;
    render(
      withItemActions(
        <MobileOpportunityList
          rows={[
            priced(1, 'Small', 2, 100),
            priced(2, 'Large', 10, 900),
            priced(3, 'Unpriced', 3, null),
            priced(4, 'Stranded', 4, null, { reactionLocation: 'unset' }),
          ]}
          showCharacterColumn={false}
          selectedIds={new Set()}
          onToggleSelected={() => {}}
          onClearSelected={() => {}}
          onCompare={() => {}}
          onStartPlan={() => Promise.resolve(false)}
          onViewHistory={() => {}}
          skillGateFor={() => undefined}
          nameForSkill={(id) => String(id)}
          nameForCharacter={(id) => String(id)}
        />,
        fakeItemActions()
      ),
      { wrapper: MemoryRouter }
    );
    await user.click(screen.getByRole('button', { name: /Sort by/ }));
    await user.click(screen.getByRole('menuitem', { name: 'Profit, all runs' }));
    const cards = screen.getAllByRole('listitem');
    expect(cards[0]).toHaveTextContent('Large');
    expect(cards[0]).toHaveTextContent('+900');
    expect(cards[0]).toHaveTextContent('×10');
    expect(cards[1]).toHaveTextContent('Small');
    const unpriced = cards.find((card) => card.textContent?.includes('Unpriced'))!;
    expect(unpriced).toHaveTextContent('— ×3');
    const stranded = cards.find((card) => card.textContent?.includes('Stranded'))!;
    expect(stranded).not.toHaveTextContent('×4');
  });
});
