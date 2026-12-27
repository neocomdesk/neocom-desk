import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { LpBalanceChip } from './LpBalanceChip';

function open(onCommit: (lp: number | null) => void) {
  render(<LpBalanceChip playerLp={5000} typed={false} hasOwnBalance onCommit={onCommit} />);
  fireEvent.click(screen.getByRole('button'));
  return screen.getByRole('textbox');
}

describe('LpBalanceChip', () => {
  it('leaves the balance alone when the field is left unchanged', () => {
    const onCommit = vi.fn();
    fireEvent.blur(open(onCommit));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('keeps the field open on Enter when the text is not a number', () => {
    const onCommit = vi.fn();
    const field = open(onCommit);
    fireEvent.change(field, { target: { value: 'lots' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(screen.getByRole('textbox')).toHaveAttribute('aria-invalid', 'true');
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('takes a new figure, shorthand included, and clears on an empty field', () => {
    const onCommit = vi.fn();
    const field = open(onCommit);
    fireEvent.change(field, { target: { value: '12k' } });
    fireEvent.blur(field);
    expect(onCommit).toHaveBeenLastCalledWith(12_000);

    fireEvent.click(screen.getByRole('button'));
    const again = screen.getByRole('textbox');
    fireEvent.change(again, { target: { value: '' } });
    fireEvent.blur(again);
    expect(onCommit).toHaveBeenLastCalledWith(null);
  });
});
