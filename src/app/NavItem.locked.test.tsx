import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { NavItem } from './NavItem';

describe('NavItem locked', () => {
  it('keeps the rail row styles under the Tooltip wrapper', () => {
    render(
      <MemoryRouter>
        <NavItem to="/mining" label="Mining" locked />
      </MemoryRouter>
    );
    const link = screen.getByRole('link', { name: 'Mining' });
    expect(link.className).toContain('uppercase');
    expect(link.className).not.toContain('=>');
  });

  it.each([
    ['rail', undefined],
    ['tab', 3],
    ['tile', undefined],
    ['bar', 3],
  ] as const)('marks a %s entry with a lock and describes why', (presentation, badge) => {
    render(
      <MemoryRouter>
        <NavItem to="/mining" label="Mining" locked badge={badge} presentation={presentation} />
      </MemoryRouter>
    );
    const link = screen.getByRole('link');
    expect(link.querySelector('[data-locked-mark]')).toHaveAttribute('aria-hidden', 'true');
    expect(link.querySelector('.bg-warning')).toBeNull();
    expect(link).toHaveAccessibleName(badge ? 'Alerts, 3 waiting' : 'Mining');
    expect(link).toHaveAccessibleDescription('Needs a new login');
  });

  it('moves the lock left of an attention dot, which keeps its accent', () => {
    render(
      <MemoryRouter>
        <NavItem to="/mining" label="Mining" locked attention presentation="tab" />
      </MemoryRouter>
    );
    const link = screen.getByRole('link');
    expect(link.querySelector('[data-locked-mark]')).toHaveClass('left-1');
    expect(link.querySelector('[data-attention-dot]')).toHaveClass('bg-accent');
    expect(link).toHaveAccessibleName('Mining, needs attention');
    expect(link).toHaveAccessibleDescription('Needs a new login');
  });
});
