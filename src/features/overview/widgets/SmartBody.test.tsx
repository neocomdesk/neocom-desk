// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { SmartBody } from './SmartBody';
import type { SmartItem, SmartModel } from './data/types';
import type { WidgetSize } from './kinds';
import { limitSections } from './smartLimit';

afterEach(cleanup);

const item = (n: number): SmartItem => ({
  key: `i${n}`,
  picture: { kind: 'item', typeId: 587 },
  name: `Item ${n}`,
  value: `${n}h`,
  tone: 'clear',
  to: `/industry?highlight=${n}`,
});
const items = (count: number, from = 1) => Array.from({ length: count }, (_, i) => item(from + i));

const model = (over: Partial<SmartModel> = {}): SmartModel => ({
  layout: 'rows',
  lead: { pictures: [], name: 'Lead item', state: '5h', tone: 'warning', next: 'Next: other' },
  sections: [{ key: 'all', items: items(6) }],
  ...over,
});

const show = (size: WidgetSize, over?: Partial<SmartModel>, inert = false) =>
  render(
    <MemoryRouter>
      <SmartBody model={model(over)} size={size} inert={inert} />
    </MemoryRouter>
  );

describe('SmartBody', () => {
  it('shows only the lead item at S', () => {
    show('S');
    expect(screen.getByText('Lead item')).toBeInTheDocument();
    expect(screen.queryByText('Item 1')).toBeNull();
  });

  it('says how many rows are hidden, and shows them on request', async () => {
    show('M');
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    await userEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
  });

  it('opens each row at its own place', () => {
    show('L');
    expect(screen.getByRole('link', { name: /Item 1/ })).toHaveAttribute(
      'href',
      '/industry?highlight=1'
    );
  });

  it('links nothing in a preview', () => {
    show('L', undefined, true);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('uses the groups at Full only', () => {
    const groups = [{ key: 'jita', title: 'Jita', items: items(1) }];
    const { unmount } = show('F', { groups });
    expect(screen.getByRole('heading', { name: 'Jita' })).toBeInTheDocument();
    unmount();
    show('L', { groups });
    expect(screen.queryByRole('heading', { name: 'Jita' })).toBeNull();
  });

  it('falls back to the lead when there is nothing to list', () => {
    show('L', { sections: [] });
    expect(screen.getByText('Lead item')).toBeInTheDocument();
  });
});

describe('SmartBody figures', () => {
  it('keeps the figures when there is nothing to list', () => {
    show('M', { sections: [], figures: { items: [{ label: 'Accelerator', value: '1h 0m' }] } });
    expect(screen.getByText('Accelerator')).toBeInTheDocument();
  });

  it('opens Show info for a row with an item', async () => {
    show('M', {
      sections: [{ key: 'q', items: [{ ...item(1), to: undefined, info: { typeId: 3300 } }] }],
    });
    expect(screen.getByRole('button', { name: /Item 1/ })).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
  });
});

describe('limitSections', () => {
  const counts = (limit: number, ...sizes: number[]) =>
    limitSections(
      sizes.map((n, i) => ({ key: String(i), items: items(n, i * 10) })),
      limit
    ).map((section) => section.items.length);

  it('shares the rows so one long section cannot hide another', () => {
    expect(counts(4, 10, 10)).toEqual([2, 2]);
    expect(counts(4, 1, 10)).toEqual([1, 3]);
    expect(counts(9, 2, 3)).toEqual([2, 3]);
    expect(counts(2, 1, 1, 1)).toEqual([1, 1]);
  });
});
