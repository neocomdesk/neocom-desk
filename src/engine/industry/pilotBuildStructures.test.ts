import { describe, expect, it } from 'vitest';
import { DAY_MS } from '@/lib/age';
import { pilotBuildStructureIds } from './pilotBuildStructures';

const NOW = Date.parse('2026-12-19T12:00:00Z');
const A = 1_000_000_000_001;
const B = 1_000_000_000_002;

const job = (facility_id: number, activity_id = 1, ageDays = 1) => ({
  facility_id,
  activity_id,
  end_date: new Date(NOW - ageDays * DAY_MS).toISOString(),
});

const corp = (
  structure_id: number,
  state: string,
  service = 'online',
  name = 'Manufacturing (Standard)'
) => ({ structure_id, state, services: [{ name, state: service }] });

describe('pilotBuildStructureIds', () => {
  it('lists corporation structures first, then job structures, each once', () => {
    expect(pilotBuildStructureIds([job(B), job(A)], [corp(A, 'shield_vulnerable')], NOW)).toEqual([
      A,
      B,
    ]);
  });

  it('keeps only recent manufacturing jobs in player structures', () => {
    expect(pilotBuildStructureIds([job(A, 11), job(B, 1, 91), job(60_003_760)], [], NOW)).toEqual(
      []
    );
    expect(pilotBuildStructureIds([job(B, 1, 89)], [], NOW)).toEqual([B]);
  });

  it('rejects a corporation structure whose manufacturing is offline, even with jobs there', () => {
    expect(
      pilotBuildStructureIds([job(A)], [corp(A, 'shield_vulnerable', 'offline')], NOW)
    ).toEqual([]);
    expect(pilotBuildStructureIds([job(A)], [corp(A, 'unanchored')], NOW)).toEqual([]);
    expect(
      pilotBuildStructureIds([], [corp(A, 'shield_vulnerable', 'online', 'Research')], NOW)
    ).toEqual([]);
  });
});
