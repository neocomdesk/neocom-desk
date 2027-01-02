import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord } from '@/db';
import { planJobStatus } from './planJob';

const NOW = Date.parse('2026-06-01T00:00:00Z');
const plan = { id: 'p', blueprintTypeID: 10 } as BuildPlanRecord;
const job = (
  over: Partial<{ activity_id: number; blueprint_type_id: number; end_date: string }>
) => ({
  activity_id: 1,
  blueprint_type_id: 10,
  end_date: '2026-06-01T01:00:00Z',
  ...over,
});

describe('planJobStatus', () => {
  it('is null without a matching job', () => {
    expect(planJobStatus(plan, [job({ blueprint_type_id: 11 })], NOW)).toBeNull();
  });

  it('ignores research on the same blueprint', () => {
    expect(planJobStatus(plan, [job({ activity_id: 4 })], NOW)).toBeNull();
  });

  it('reports the soonest time left', () => {
    expect(planJobStatus(plan, [job({ end_date: '2026-06-01T03:00:00Z' }), job({})], NOW)).toEqual({
      ready: false,
      secondsLeft: 3600,
    });
  });

  it('is ready once any matching job has ended', () => {
    expect(planJobStatus(plan, [job({}), job({ end_date: '2026-05-31T00:00:00Z' })], NOW)).toEqual({
      ready: true,
      secondsLeft: 0,
    });
  });
});
