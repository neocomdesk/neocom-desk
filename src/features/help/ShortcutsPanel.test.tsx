import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import en from '@/i18n/locales/en.json';
import '@/i18n';
import { PASTE_DETECTORS } from '@/engine/import/pasteDestination';
import { ShortcutsPanel } from './ShortcutsPanel';

function headings(): string[] {
  return screen.getAllByRole('heading').map((heading) => heading.textContent ?? '');
}

describe('ShortcutsPanel', () => {
  it('lists keyboard shortcuts first with a mouse', () => {
    render(<ShortcutsPanel />);
    const all = headings();
    expect(all.indexOf('Keyboard shortcuts')).toBeLessThan(all.indexOf('Paste anywhere'));
  });

  it('puts Paste anywhere first under a finger and still lists the shortcuts', () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = (query: string) =>
      ({ ...matchMedia(query), matches: query === '(pointer: coarse)' }) as MediaQueryList;
    try {
      render(<ShortcutsPanel />);
      const all = headings();
      expect(all.indexOf('Paste anywhere')).toBeLessThan(all.indexOf('Keyboard shortcuts'));
      expect(all).toContain('Keyboard shortcuts');
    } finally {
      window.matchMedia = matchMedia;
    }
  });

  it('lists each paste type once, in the order of its first detector', () => {
    render(<ShortcutsPanel />);
    const panel = screen.getByRole('heading', { name: 'Paste anywhere' }).closest('section')!;
    const rows = within(panel)
      .getAllByRole('term')
      .map((term) => term.textContent);
    const labels = en.shortcuts.pasteDestinations;
    const ids = [...new Set(PASTE_DETECTORS.map(({ id }) => id))];
    expect(rows).toEqual([en.shortcuts.paste, ...ids.map((id) => labels[id].label)]);
  });
});
