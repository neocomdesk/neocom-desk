import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { baseFittingStats } from '@/engine/fittings/__fixtures__/fittingStats';
import type { Fitting, FittingStats, OffenseStats } from '@/engine/fittings/types';
import { FittingStreamSummary } from './FittingStreamSummary';

const GUN = 2969;
const FIT: Fitting = {
  name: 'Loki',
  shipTypeId: 29990,
  modules: [0, 1].map((slotIndex) => ({ slot: 'high', slotIndex, typeId: GUN, state: 'active' })),
  drones: [],
  cargo: [],
};
const NO_GUNS: Fitting = { ...FIT, modules: [] };

function show(
  offense: Partial<OffenseStats>,
  fitting = NO_GUNS,
  extra: Partial<FittingStats> = {}
) {
  const base = baseFittingStats();
  const stats: FittingStats = {
    ...base,
    ehp: 92_307,
    offense: { ...base.offense, weapons: [], dps: 0, chargelessWeaponCount: 0, ...offense },
    ...extra,
  };
  render(
    <FittingStreamSummary
      fitting={fitting}
      stats={stats}
      price={null}
      typeName={(id) => `Type ${id}`}
      hardpointKindOf={() => 'turret'}
    />
  );
}

describe('FittingStreamSummary', () => {
  it('leads with the damage of a fit that is firing', () => {
    show({ dps: 128.9 });
    expect(screen.getByText('129 DPS')).toBeInTheDocument();
    expect(screen.getByText('92,307')).toBeInTheDocument();
  });

  it('names the guns with no ammo in place of 0 DPS', () => {
    show({ chargelessWeaponCount: 2 }, FIT);
    expect(screen.getByText('2× Type 2969')).toBeInTheDocument();
    expect(screen.getByText('No ammo loaded')).toBeInTheDocument();
    expect(screen.queryByText(/DPS/)).not.toBeInTheDocument();
  });

  it('leaves damage out of a fit with no weapons', () => {
    show({});
    expect(screen.queryByText('Offense')).not.toBeInTheDocument();
    expect(screen.queryByText(/DPS/)).not.toBeInTheDocument();
    expect(screen.getByText('EHP', { selector: 'dt' })).toBeInTheDocument();
  });

  it('leads with neutralizing on a ship with no weapons', () => {
    const { support } = baseFittingStats();
    const row = { kind: 'neutralizer', typeId: 12267, count: 4, amount: 60 } as const;
    show({}, NO_GUNS, {
      support: { ...support, rows: [{ ...row, optimal: 10_000, falloff: 5_000, effects: [] }] },
    });
    expect(screen.getByText('Support out').nextSibling).toHaveTextContent('60.0 GJ/s neutralized');
  });

  it('shows nothing before the stats arrive', () => {
    render(
      <FittingStreamSummary
        fitting={NO_GUNS}
        stats={null}
        price={null}
        typeName={String}
        hardpointKindOf={() => null}
      />
    );
    expect(screen.queryByText('EHP')).not.toBeInTheDocument();
  });
});
