import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { QuickbarList, type QuickbarListProps } from './QuickbarList';
import { fakeItemActions, FakeItemActions } from './__fixtures__/itemActions';

const items = [{ typeId: 34, name: 'Tritanium', characterId: 1, position: 0 }];

function renderList(overrides: Partial<QuickbarListProps> = {}) {
  const props: QuickbarListProps = {
    items,
    selectedTypeId: null,
    onSelect: vi.fn(),
    onRemove: vi.fn(),
    onReorder: vi.fn(),
    onViewInAppraisal: vi.fn(),
    ...overrides,
  };
  const actions = fakeItemActions();
  render(
    <MemoryRouter>
      <FakeItemActions actions={actions}>
        <QuickbarList {...props} />
      </FakeItemActions>
    </MemoryRouter>
  );
  return { ...props, actions };
}

describe('QuickbarList row controls', () => {
  it('has a ⋮ menu with Show info and Remove, and no bell or ×', async () => {
    const user = userEvent.setup();
    renderList();
    expect(screen.queryByRole('button', { name: /price alert/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove Tritanium/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'More actions for Tritanium' }));
    expect(screen.getByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toHaveClass('text-danger');
  });

  it('opens the same menu on right-click', () => {
    renderList();
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Tritanium' }));
    expect(screen.getByRole('menuitem', { name: 'Show info' })).toBeInTheDocument();
  });

  it('Show info opens the item detail', async () => {
    const user = userEvent.setup();
    const { actions } = renderList();
    await user.click(screen.getByRole('button', { name: 'More actions for Tritanium' }));
    await user.click(screen.getByRole('menuitem', { name: 'Show info' }));
    expect(actions.showInfo).toHaveBeenCalledWith(34, 'Tritanium');
  });

  it('Remove calls onRemove', async () => {
    const user = userEvent.setup();
    const props = renderList();
    await user.click(screen.getByRole('button', { name: 'More actions for Tritanium' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    expect(props.onRemove).toHaveBeenCalledWith(34);
  });

  it('Move up / Move down swap with the neighbours, absent at the ends', async () => {
    const user = userEvent.setup();
    const three = [34, 35, 36].map((typeId, position) => ({
      typeId,
      name: `Item ${typeId}`,
      characterId: 1,
      position,
    }));
    const props = renderList({ items: three });
    await user.click(screen.getByRole('button', { name: 'More actions for Item 35' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move up' }));
    expect(props.onReorder).toHaveBeenCalledWith(35, 34);
    await user.click(screen.getByRole('button', { name: 'More actions for Item 35' }));
    await user.click(screen.getByRole('menuitem', { name: 'Move down' }));
    expect(props.onReorder).toHaveBeenCalledWith(35, 36);
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'More actions for Item 34' }));
    expect(screen.queryByRole('menuitem', { name: 'Move up' })).not.toBeInTheDocument();
  });

  it('keeps the target text on the row', () => {
    renderList({
      items: [{ ...items[0], targetPrice: 5_000_000, targetDirection: 'above' }],
    });
    expect(screen.getByRole('button', { name: /^Tritanium/ })).toHaveTextContent('≥ 5M');
  });

  it('selects the item on a name click', async () => {
    const user = userEvent.setup();
    const props = renderList();
    await user.click(screen.getByRole('button', { name: 'Tritanium' }));
    expect(props.onSelect).toHaveBeenCalledWith(34);
  });
});

describe('QuickbarList selection', () => {
  it('marks only the selected row aria-current and gives it the selected treatment', () => {
    renderList({
      items: [...items, { typeId: 35, name: 'Pyerite', characterId: 1, position: 1 }],
      selectedTypeId: 34,
    });
    const selected = screen.getByRole('button', { name: 'Tritanium' });
    expect(selected).toHaveAttribute('aria-current', 'true');
    expect(selected.closest('li')).toHaveClass('border-l-accent');
    const other = screen.getByRole('button', { name: 'Pyerite' });
    expect(other).not.toHaveAttribute('aria-current');
    expect(other.closest('li')).not.toHaveClass('border-l-accent');
  });
});

describe('QuickbarList price against paid', () => {
  it('shows a signed chip only for items with a covered basis', () => {
    const two = [...items, { typeId: 35, name: 'Pyerite', characterId: 1, position: 1 }];
    renderList({
      items: two,
      vsPaid: new Map([[34, { percent: 50, paid: 4, price: 6, units: 100 }]]),
    });
    expect(screen.getByText(/^\+50%/)).toBeInTheDocument();
    expect(screen.getAllByText(/against what you paid/)).toHaveLength(1);
  });

  it('shows a negative figure with its minus sign', () => {
    renderList({ vsPaid: new Map([[34, { percent: -12, paid: 5, price: 4.4, units: 10 }]]) });
    expect(screen.getByText(/^-12%/)).toBeInTheDocument();
  });

  it('shows no chip without a basis', () => {
    renderList();
    expect(screen.queryByText(/against what you paid/)).not.toBeInTheDocument();
  });
});

describe('QuickbarList vs 90d', () => {
  const three = [34, 35, 36].map((typeId, position) => ({
    typeId,
    name: `Item ${typeId}`,
    characterId: 1,
    position,
  }));
  const paid = (percent: number) => ({ percent, paid: 10, price: 11, units: 5 });
  const names = () => screen.getAllByRole('listitem').map((row) => row.textContent);

  it('shows one percentage a row, the drop winning over vs paid', () => {
    renderList({
      items: three,
      vsPaid: new Map([
        [34, paid(12)],
        [35, paid(9)],
      ]),
      vs90d: new Map([
        [34, -31],
        [35, -12],
      ]),
    });
    const [first, second, third] = names();
    expect(first).toContain('−31% 90d');
    expect(first).not.toContain('+12%');
    expect(second).toContain('+9%');
    expect(second).not.toContain('90d');
    expect(third).not.toContain('%');
  });

  it('lists the lowest first, unknown last, and back again', async () => {
    const user = userEvent.setup();
    renderList({
      items: three,
      vs90d: new Map([
        [35, -5],
        [36, -40],
      ]),
    });
    await user.click(screen.getByRole('button', { name: 'vs 90d' }));
    expect(names()[0]).toContain('Item 36');
    expect(names()[1]).toContain('−5% 90d');
    expect(names()[2]).toContain('Item 34');
    await user.click(screen.getByRole('button', { name: 'More actions for Item 35' }));
    expect(screen.queryByRole('menuitem', { name: 'Move up' })).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'My order' }));
    expect(names()[0]).toContain('Item 34');
  });
});
