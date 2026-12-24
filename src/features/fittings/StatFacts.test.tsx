import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@/i18n';
import { neutralExtendedStats } from '@/engine/fittings/__fixtures__/fittingStats';
import type { FittingStats } from '@/engine/fittings/types';
import { HeatFigure } from './StatFacts';
import { StatPreviewProvider } from './statPreview';

const before = { ...neutralExtendedStats(), ehp: 20000, unheated: null } as unknown as FittingStats;
const after = { ...before, ehp: 24000 } as FittingStats;
const format = (s: FittingStats) => `${s.ehp} EHP`;

function show(compact: boolean) {
  const { container } = render(
    <StatPreviewProvider
      delta={{ changes: [], count: 0, before, after: { ...after, ehp: before.ehp + 4000 } }}
    >
      <HeatFigure stats={before} format={format} better="higher" compact={compact} />
    </StatPreviewProvider>
  );
  return container;
}

describe('HeatFigure while previewing', () => {
  it('spells out before and after', () => {
    expect(show(false).textContent).toContain('→');
    expect(screen.getByText(/→/).getAttribute('data-verdict')).toBe('better');
  });

  it('keeps one short figure with a direction mark when compact', () => {
    const container = show(true);
    const mark = container.querySelector('[data-verdict]');
    expect(mark?.getAttribute('data-verdict')).toBe('better');
    expect(mark?.querySelector('svg')).not.toBeNull();
    expect(mark?.textContent).toBe(`${before.ehp + 4000} EHP`);
  });
});
