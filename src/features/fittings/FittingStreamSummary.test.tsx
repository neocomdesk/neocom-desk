import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@/i18n';
import { baseFittingStats } from '@/engine/fittings/__fixtures__/fittingStats';
import type { SupportKind, SupportRow } from '@/engine/fittings/support';
import type { FittingStats, OffenseStats } from '@/engine/fittings/types';
import { FittingStreamSummary } from './FittingStreamSummary';

const GUN = 2969;

const supportRow = (kind: SupportKind, typeId: number, amount: number): SupportRow => ({
  kind,
  typeId,
  count: 1,
  amount,
  optimal: 10_000,
  falloff: 5_000,
  effects: [],
});

function show(offense: Partial<OffenseStats>, supportRows: SupportRow[] = [], maxVelocity = 814) {
  const base = baseFittingStats();
  const stats: FittingStats = {
    ...base,
    ehp: 92_307,
    offense: { ...base.offense, weapons: [], dps: 0, chargelessWeaponCount: 0, ...offense },
    support: { ...base.support, rows: supportRows },
    navigation: { ...base.navigation, maxVelocity },
  };
  render(<FittingStreamSummary stats={stats} price={null} typeName={(id) => `Type ${id}`} />);
}

const supportLead = () => screen.getByText('Support out').nextSibling;

describe('FittingStreamSummary', () => {
  it('leads with the damage of a fit that is firing', () => {
    show({ dps: 128.9 });
    expect(screen.getByText('129 DPS')).toBeInTheDocument();
    expect(screen.getByText('92,307')).toBeInTheDocument();
  });

  it('names the guns with no ammo in place of 0 DPS', () => {
    show({ chargelessWeaponCount: 2, chargelessWeapons: new Map([[GUN, 2]]) });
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
    show({}, [supportRow('neutralizer', 12267, 60)]);
    expect(supportLead()).toHaveTextContent('60.0 GJ/s neutralized');
  });

  it('leads a logistics ship with all its repairs, whatever sits in the first slot', () => {
    show({}, [
      supportRow('capTransfer', 1, 50),
      supportRow('remoteArmor', 2, 100),
      supportRow('remoteArmor', 3, 20),
    ]);
    expect(supportLead()).toHaveTextContent('120.0');
  });

  it('counts the module rows that do not fit in the frame', () => {
    show(
      {},
      [1, 2, 3, 4, 5, 6].map((id) => supportRow('web', id, -60))
    );
    expect(screen.getByText('1× Type 4')).toBeInTheDocument();
    expect(screen.queryByText('1× Type 5')).not.toBeInTheDocument();
    expect(screen.getByText('+2 more')).toBeInTheDocument();
  });

  it('leaves the speed out of a hull that cannot move', () => {
    show({}, [], 0);
    expect(screen.queryByText('Speed')).not.toBeInTheDocument();
  });

  it('shows nothing before the stats arrive', () => {
    render(<FittingStreamSummary stats={null} price={null} typeName={String} />);
    expect(screen.queryByText('EHP')).not.toBeInTheDocument();
  });
});
