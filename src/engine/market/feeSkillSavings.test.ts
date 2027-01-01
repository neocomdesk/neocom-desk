import { describe, expect, it } from 'vitest';
import { feeSkillSavings } from './feeSkillSavings';

const NOW = Date.parse('2027-01-31T00:00:00Z');
const NPC_CORP = 1_000_035;
const SCC = 1_000_132;
const PLAYER_CORP = 98_000_001;

const tax = (amount: number, date = '2027-01-20T00:00:00Z') => ({
  ref_type: 'transaction_tax',
  amount,
  date,
});
const fee = (amount: number, second = NPC_CORP, date = '2027-01-20T00:00:00Z') => ({
  ref_type: 'brokers_fee',
  amount,
  date,
  second_party_id: second,
});
const levels = { accountingLevel: 3, brokerRelationsLevel: 3 };

describe('feeSkillSavings', () => {
  it('saves the next Accounting level share of the sales tax paid in the last 30 days', () => {
    const [saving, ...rest] = feeSkillSavings(
      [tax(-502_500), tax(-502_500), tax(-9_000_000, '2026-12-01T00:00:00Z')],
      levels,
      NOW
    );
    expect(rest).toEqual([]);
    expect(saving).toMatchObject({ skill: 'accounting', level: 4 });
    expect(saving?.isk).toBeCloseTo((1_005_000 * 0.11) / 0.67, 2);
  });

  it('counts only NPC station broker fees, at zero standing', () => {
    const savings = feeSkillSavings(
      [fee(-2_100_000), fee(-5_000_000, SCC), fee(-5_000_000, PLAYER_CORP)],
      levels,
      NOW
    );
    expect(savings).toHaveLength(1);
    expect(savings[0]).toMatchObject({ skill: 'brokerRelations', level: 4 });
    expect(savings[0]?.isk).toBeCloseTo(300_000, 2);
  });

  it('saves nothing below the 100 ISK minimum fee', () => {
    expect(feeSkillSavings([fee(-100)], levels, NOW)).toEqual([]);
    expect(feeSkillSavings([fee(-105)], levels, NOW)[0]?.isk).toBeCloseTo(5, 5);
  });

  it('shows nothing for a skill at V', () => {
    expect(
      feeSkillSavings(
        [tax(-1_000), fee(-1_000)],
        { accountingLevel: 5, brokerRelationsLevel: 5 },
        NOW
      )
    ).toEqual([]);
  });

  it('shows nothing when no fees were paid', () => {
    expect(feeSkillSavings([], levels, NOW)).toEqual([]);
  });
});
