import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import '@/i18n';
import type { MarketGroupNode, MarketTypeEntry } from '@/sde/marketTypes';
import { MarketSearchResults, type MarketSearchResultsProps } from './MarketSearchResults';
import { MARKET_SEARCH_ROW_LIMIT, searchMarket } from './marketSearch';

const CATEGORIES = [
  'Ships',
  'Drones',
  'Skills',
  'Structures',
  'Trade Goods',
  'Implants',
  'Apparel',
];
const groupsById = new Map<number, MarketGroupNode>(
  CATEGORIES.map((name, index) => [
    index + 10,
    { id: index + 10, name, parentId: null, hasTypes: true },
  ])
);
const type = (typeId: number, name: string, marketGroupId: number): MarketTypeEntry => ({
  typeId,
  name,
  marketGroupId,
  volume: 1,
});
const SHIP = type(1, 'Raven', 10);
const DRONE = type(2, 'Raven Drone', 11);

function props(
  types: readonly MarketTypeEntry[],
  query = 'raven',
  over: Partial<MarketSearchResultsProps> = {}
): MarketSearchResultsProps {
  return {
    result: searchMarket(types, groupsById, query)!,
    groupsById,
    onSelect: () => {},
    selectedTypeId: null,
    ...over,
  };
}
const rows = () => screen.getAllByRole('listitem').map((row) => row.textContent);

describe('MarketSearchResults', () => {
  it('names each row by its item, says its category, and opens it', () => {
    const onSelect = vi.fn();
    render(<MarketSearchResults {...props([SHIP, DRONE], 'raven', { onSelect })} />);
    const row = screen.getByRole('button', { name: 'Raven', description: 'Ships' });
    fireEvent.click(row);
    expect(onSelect).toHaveBeenCalledWith(1);
  });

  it('narrows to one category, and shows all again on a second press', () => {
    render(<MarketSearchResults {...props([SHIP, DRONE])} />);
    const chip = screen.getByRole('button', { name: 'Drones1' });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(rows()).toHaveLength(1);
    fireEvent.click(chip);
    expect(rows()).toHaveLength(2);
  });

  it('drops the picked category when the search changes, so it never hides the best match', () => {
    const { rerender } = render(<MarketSearchResults {...props([SHIP, DRONE])} />);
    fireEvent.click(screen.getByRole('button', { name: 'Drones1' }));
    rerender(<MarketSearchResults {...props([SHIP, DRONE], 'rave')} />);
    expect(rows()).toHaveLength(2);
  });

  it('offers no chips when every match is in one category', () => {
    render(<MarketSearchResults {...props([SHIP])} />);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('folds a long run of categories and keeps the picked one in view', () => {
    const many = CATEGORIES.map((name, index) => type(index + 1, `Raven ${name}`, index + 10));
    render(<MarketSearchResults {...props(many)} />);
    const pressable = () =>
      screen.getAllByRole('button').filter((button) => button.hasAttribute('aria-pressed'));
    expect(pressable()).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Show all (7 total)' }));
    expect(pressable()).toHaveLength(7);
    const last = pressable().at(-1)!;
    fireEvent.click(last);
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer' }));
    expect(pressable()).toHaveLength(4);
    expect(pressable()).toContain(last);
  });

  it('caps the rows, and a category brings back the ones past the cap', () => {
    const ships = Array.from({ length: MARKET_SEARCH_ROW_LIMIT }, (_, i) =>
      type(100 + i, `Raven ${i}`, 10)
    );
    render(<MarketSearchResults {...props([...ships, type(500, 'Zz Raven Drone', 11)])} />);
    expect(rows()).toHaveLength(MARKET_SEARCH_ROW_LIMIT);
    expect(screen.getByText(/^Showing 50 of 51 matches/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Drones1' }));
    expect(screen.getByRole('button', { name: 'Zz Raven Drone' })).toBeTruthy();
    expect(screen.queryByText(/^Showing/)).toBeNull();
  });

  it('says when the names are only similar', () => {
    render(<MarketSearchResults {...props([SHIP], 'ravne')} />);
    expect(screen.getByText('No exact match. Showing similar names.')).toBeTruthy();
  });

  it('marks a match nobody sells in the region', () => {
    const noOrders = { regionName: 'The Forge', hasOrders: (typeId: number) => typeId === 1 };
    render(<MarketSearchResults {...props([SHIP, DRONE], 'raven', { noOrders })} />);
    expect(screen.getAllByText('No orders in The Forge')).toHaveLength(1);
    expect(
      screen.getByRole('button', { name: 'Raven Drone', description: /No orders in The Forge/ })
    ).toBeTruthy();
  });
});
