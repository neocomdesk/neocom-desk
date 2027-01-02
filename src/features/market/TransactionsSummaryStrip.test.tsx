import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TransactionsSummaryStrip } from './TransactionsSummaryStrip';
import type { WalletTransaction } from '@/esi/endpoints';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts ? `${key} ${JSON.stringify(opts)}` : key,
  }),
}));

const fill = (id: number, date: string): WalletTransaction => ({
  transaction_id: id,
  date,
  location_id: 1,
  type_id: 34,
  unit_price: 5,
  quantity: 1,
  client_id: 1,
  is_buy: false,
  is_personal: true,
  journal_ref_id: id,
});
const FILLS = [fill(1, '2026-10-05T23:30:00Z'), fill(2, '2026-10-20T01:00:00Z')];

describe('TransactionsSummaryStrip range line', () => {
  it('shows no range while the filter has no dates', () => {
    render(
      <TransactionsSummaryStrip transactions={FILLS} range={{ startDate: null, endDate: null }} />
    );
    expect(screen.queryByText(/transactionsRange/)).toBeNull();
  });

  it('shows the filter start and end, filling a missing side from the fills in UTC', () => {
    render(
      <TransactionsSummaryStrip
        transactions={FILLS}
        range={{ startDate: '2026-10-01', endDate: null }}
      />
    );
    const text = screen.getByText(/transactionsRange/).textContent ?? '';
    expect(text).toContain('"from":"10/1/2026"');
    expect(text).toContain('"to":"10/20/2026"');
  });
});

describe('TransactionsSummaryStrip fees', () => {
  const trading = {
    margin: 0,
    matched: 0,
    sales: 0,
    brokerFees: 0,
    salesTax: 0,
    archiveSince: null,
    uncosted: { sales: 0, revenue: 0 },
  };

  it('shows no sales tax figure and no saving line when no fees were paid', () => {
    render(<TransactionsSummaryStrip transactions={FILLS} trading={trading} />);
    expect(screen.queryByText(/wallet\.salesTax/)).toBeNull();
    expect(screen.queryByText(/wallet\.feeSavingPeriod/)).toBeNull();
  });

  it('shows the sales tax paid and names the next skill level', () => {
    render(
      <TransactionsSummaryStrip
        transactions={FILLS}
        trading={{ ...trading, salesTax: 1200 }}
        savings={[{ skill: 'accounting', level: 5, isk: 2_000_000 }]}
      />
    );
    expect(screen.getByText('wallet.salesTax')).toBeInTheDocument();
    const line = screen.getByText(/wallet\.accountingSaving \{"level":"V"\}/);
    expect(line).toHaveTextContent('2M');
    expect(screen.queryByText(/brokerRelationsSaving/)).toBeNull();
  });
});
