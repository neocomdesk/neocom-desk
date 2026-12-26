import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { WithLpCell } from './WithLpCell';

const value = {
  redemptions: 12,
  profit: 1000,
  daysToSell: null,
  noSales: false,
  materialsShort: false,
  units: 120,
  unsold: 0,
};

describe('WithLpCell', () => {
  it('marks a shortfall with a warning icon that says what is short', () => {
    render(<WithLpCell value={{ ...value, unsold: 116 }} />);
    expect(
      screen.getByRole('img', { name: 'Only 4 of 120 units have buyers right now' })
    ).toBeInTheDocument();
    expect(screen.queryByText(/have buyers/)).not.toBeInTheDocument();
  });

  it('draws no mark when nothing is short', () => {
    render(<WithLpCell value={value} />);
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
  });
});
