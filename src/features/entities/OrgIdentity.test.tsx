import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OrgLogo } from './OrgIdentity';

describe('OrgLogo', () => {
  it('puts a glyph in the same box when a logo fails, and tries the next one', () => {
    const { container, rerender } = render(<OrgLogo kind="corporation" id={11} size="md" />);
    const logo = container.querySelector('img')!;
    const box = logo.className;
    fireEvent.error(logo);
    expect(container.querySelector('img')).toBeNull();
    const glyph = container.querySelector('svg')!.parentElement!;
    expect(glyph).toHaveClass(...box.split(' '));
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
    rerender(<OrgLogo kind="corporation" id={12} size="md" />);
    expect(container.querySelector('img')!.src).toContain('/corporations/12/logo');
  });
});
