import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SearchColumnLabels, SearchResultRow } from './SearchResultRow';

const t = (key: string) => key;

function renderRow(props: Partial<ComponentProps<typeof SearchResultRow>> = {}) {
  return render(
    <MemoryRouter>
      <SearchResultRow
        layout="table"
        typeId={16238}
        name="Cormorant"
        packaged={false}
        quantity={1}
        unitVolume={52_000}
        value={449_900}
        trail={['Rens 6 - Moon 8', 'Station Container']}
        stationHref="/assets/items/60004588"
        stationId={60004588}
        security={0.9}
        jumps={{ kind: 'known', jumps: 4 }}
        href="/assets/items/60004588/i:1"
        characterBadge={null}
        showCharacter={false}
        showVolume
        wrap={(children) => children}
        t={t}
        {...props}
      />
    </MemoryRouter>
  );
}

describe.each(['table', 'card'] as const)('SearchResultRow as a %s row', (layout) => {
  it('opens the item, names it first and shows where it is and how far', () => {
    renderRow({ layout, gameName: 'Pew Pew' });
    expect(screen.getByRole('link', { name: 'Pew Pew, Cormorant' })).toHaveAttribute(
      'href',
      '/assets/items/60004588/i:1'
    );
    expect(screen.getByRole('link', { name: 'Pew Pew, Cormorant' })).toHaveAccessibleDescription(
      /Rens 6 - Moon 8/
    );
    expect(screen.getByText('Pew Pew')).toHaveClass('font-medium');
    expect(screen.getByText('Cormorant')).toHaveClass('text-text-dim');
    expect(screen.getByText(/Station Container/)).toBeInTheDocument();
    expect(screen.getByText('0.9')).toBeInTheDocument();
    const jumps = screen.getByRole('button', { name: 'assets.jumpsAway.value' });
    expect(jumps.closest('a')).toBeNull();
  });

  it('says Here at zero jumps', () => {
    renderRow({ layout, jumps: { kind: 'known', jumps: 0 } });
    expect(screen.getByText('assets.myShips.here')).toBeInTheDocument();
  });

  it('marks a packaged ship and a blueprint copy', () => {
    renderRow({ layout, packaged: true, blueprintKind: 'copy' });
    expect(screen.getByText('assets.myShips.packaged')).toBeInTheDocument();
    expect(screen.getByText('assets.blueprintBadge.copy.label')).toBeInTheDocument();
  });
});

describe('SearchResultRow location', () => {
  it('links the station in the table', () => {
    renderRow();
    expect(screen.getByRole('link', { name: 'Rens 6 - Moon 8' })).toHaveAttribute(
      'href',
      '/assets/items/60004588'
    );
  });

  it('is plain text when the place is not known', () => {
    renderRow({ stationId: null });
    expect(screen.queryByRole('link', { name: 'Rens 6 - Moon 8' })).toBeNull();
  });
});

describe('SearchColumnLabels', () => {
  it('names the sorted column and asks for another', async () => {
    const onSort = vi.fn();
    render(
      <SearchColumnLabels
        showCharacter={false}
        showVolume
        sort={{ columnId: 'jumps', direction: 'asc' }}
        onSort={onSort}
        t={t}
      />
    );
    expect(screen.getByRole('button', { name: 'assets.columns.sortedAria' })).toHaveTextContent(
      'assets.myShips.columns.jumps'
    );
    await userEvent.click(screen.getByText('assets.sort.value'));
    expect(onSort).toHaveBeenCalledWith('value');
  });
});
