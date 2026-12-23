import { describe, expect, it } from 'vitest';
import { buildPlanRows, feedRows, NEWBIE, netWorthRows, VETERAN, walletRows } from './data';

const unique = (ids: readonly unknown[]) => new Set(ids).size === ids.length;

describe('veteran persona', () => {
  it('has many characters with unique ids, none shared with the new player', () => {
    expect(VETERAN).toHaveLength(24);
    expect(unique([...VETERAN, NEWBIE].map((member) => member.id))).toBe(true);
    expect(unique(VETERAN.map((member) => member.name))).toBe(true);
  });

  it('keeps a year of wallet rows without key collisions', () => {
    const { journal, transactions } = walletRows() as {
      journal: { characterId: number; id: number; date: string }[];
      transactions: { characterId: number; transaction_id: number }[];
    };
    expect(unique(journal.map((row) => `${row.characterId}:${row.id}`))).toBe(true);
    expect(unique(transactions.map((row) => `${row.characterId}:${row.transaction_id}`))).toBe(
      true
    );
    const months = new Set(journal.map((row) => row.date.slice(0, 7)));
    expect(months.size).toBeGreaterThanOrEqual(12);
  });

  it('has one net worth snapshot per character and day', () => {
    const rows = netWorthRows();
    expect(rows).toHaveLength(24 * 365);
    expect(unique(rows.map((row) => row.id))).toBe(true);
  });

  it('gives plans and alerts unique ids', () => {
    expect(unique(buildPlanRows().map((row) => row.id))).toBe(true);
    expect(unique(feedRows().map((row) => row.id))).toBe(true);
  });
});
