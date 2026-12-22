import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import '@/i18n';
import { ColoniesSection } from './GoalPlannerRail';
import type { PlannerColonyRow } from './goalPlannerModel';

const row = (planetId: number, over: Partial<PlannerColonyRow> = {}): PlannerColonyRow => ({
  planetId,
  systemId: 7,
  upgradeLevel: 4,
  planetType: 'lava',
  enabled: true,
  colony: null,
  excluded: null,
  advice: null,
  taxRate: 0.1,
  taxSource: { kind: 'player-poco', space: 'nullsec' },
  taxOverridden: false,
  systemOverridden: false,
  colonyOverridden: false,
  inherited: { taxRate: 0.1, taxAssumed: true },
  rateUnknown: true,
  taxAssumed: true,
  headsAssumed: false,
  linkCostBorrowed: false,
  ...over,
});

function renderSection(focusCustoms: boolean, rows: PlannerColonyRow[], onCustomsChange = vi.fn()) {
  return render(
    <MemoryRouter>
      <ColoniesSection
        rows={rows}
        planetName={(id) => `Planet ${id}`}
        systemName={() => 'Home'}
        size="sm"
        focusCustoms={focusCustoms}
        expanded
        onToggleExpanded={() => {}}
        onToggle={() => {}}
        onCustomsChange={onCustomsChange}
      />
    </MemoryRouter>
  );
}

describe('ColoniesSection customs rate editor', () => {
  it('renders a rate field per colony and focuses the first when deep-linked', () => {
    renderSection(true, [row(1, { excluded: 'no-detail' }), row(2), row(3)]);
    const fields = screen.getAllByRole('textbox', { name: /Customs tax/ });
    expect(fields).toHaveLength(2);
    expect(fields[0]).toHaveFocus();
    expect(fields[1]).not.toHaveFocus();
  });

  it('takes no focus without the deep link', () => {
    renderSection(false, [row(2)]);
    expect(screen.getByRole('textbox', { name: /Customs tax/ })).not.toHaveFocus();
  });
});

describe('ColoniesSection customs rate scope', () => {
  const excepted = row(2, {
    taxRate: 0.05,
    taxAssumed: false,
    taxOverridden: true,
    colonyOverridden: true,
  });

  it('edits the system by default, and one colony when asked', () => {
    const change = vi.fn();
    renderSection(false, [row(2)], change);
    const commit = (value: string) => {
      const field = screen.getByRole('textbox', { name: /Customs tax/ });
      fireEvent.change(field, { target: { value } });
      fireEvent.blur(field);
    };
    commit('7');
    expect(change).toHaveBeenLastCalledWith(expect.anything(), 'system', 7);
    fireEvent.click(screen.getByRole('button', { name: 'This colony only' }));
    commit('0');
    expect(change).toHaveBeenLastCalledWith(expect.anything(), 'colony', 0);
  });

  it('opens on the colony scope for an exception, and can clear it', () => {
    const change = vi.fn();
    renderSection(false, [excepted], change);
    expect(screen.getByRole('button', { name: 'This colony only' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('textbox', { name: /Customs tax/ })).toHaveValue('5');
    fireEvent.click(screen.getByRole('button', { name: 'Use system rate' }));
    expect(change).toHaveBeenLastCalledWith(expect.anything(), 'colony', null);
  });
});
