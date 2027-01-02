import { describe, expect, it } from 'vitest';
import type { BuildPlanRecord, JobRecord } from '@/db';
import { jobRecordFor, jobsToRecord } from './jobRecording';

const plan = (id: string, over: Partial<BuildPlanRecord> = {}): BuildPlanRecord => ({
  id,
  characterId: 91,
  name: id,
  blueprintTypeID: 100,
  runs: 19,
  me: 0,
  te: 0,
  facility: 'npcStation',
  security: 'highsec',
  hubId: 'jita',
  updatedAt: 1,
  ...over,
});

const job = (over: Record<string, unknown> = {}) => ({
  job_id: 7,
  activity_id: 1,
  blueprint_type_id: 100,
  runs: 7,
  characterId: 91,
  status: 'active',
  start_date: '2027-01-01T00:00:00Z',
  end_date: '2027-01-02T00:00:00Z',
  ...over,
});

const list = (buildPlanId: string): JobRecord => ({
  id: `list-${buildPlanId}`,
  characterId: 91,
  buildPlanId,
  kind: 'list',
  runs: 7,
  startedAt: 0,
  endsAt: 0,
  materials: [{ typeID: 34, quantity: 700, unitPrice: 4 }],
  updatedAt: 1,
});

const SINCE = Date.parse('2026-12-01T00:00:00Z');

describe('jobsToRecord', () => {
  it('records a running job against the plan that builds it', () => {
    expect(jobsToRecord([job()], [], [plan('a')], SINCE)).toEqual([
      { job: job(), plan: plan('a') },
    ]);
  });

  it('records a job only once', () => {
    const recorded = { ...list('a'), id: 'job-7', kind: 'job' as const, jobId: 7 };
    expect(jobsToRecord([job()], [recorded], [plan('a')], SINCE)).toEqual([]);
  });

  it('leaves out jobs delivered before tracking began', () => {
    const old = job({ status: 'delivered', start_date: '2026-11-01T00:00:00Z' });
    expect(jobsToRecord([old], [], [plan('a')], SINCE)).toEqual([]);
  });

  it('prefers the plan whose shopping list was copied', () => {
    const plans = [plan('a', { updatedAt: 9 }), plan('b')];
    expect(jobsToRecord([job()], [list('b')], plans, SINCE)[0]?.plan.id).toBe('b');
  });

  it('passes over a plan whose runs are all recorded', () => {
    const done = { ...list('a'), id: 'job-1', kind: 'job' as const, jobId: 1, runs: 19 };
    const plans = [plan('a', { updatedAt: 9 }), plan('b')];
    expect(jobsToRecord([job()], [done], plans, SINCE)[0]?.plan.id).toBe('b');
  });

  it('spreads jobs started together across plans that still have runs', () => {
    const jobs = [job({ runs: 19 }), job({ job_id: 8, runs: 19 })];
    const plans = [plan('a', { updatedAt: 9 }), plan('b')];
    expect(jobsToRecord(jobs, [], plans, SINCE).map((row) => row.plan.id)).toEqual(['a', 'b']);
  });

  it('matches an alt’s job to the main’s plan rather than asking for a new one', () => {
    expect(jobsToRecord([job({ characterId: 92 })], [], [plan('a')], SINCE)[0]?.plan.id).toBe('a');
  });
});

describe('jobRecordFor', () => {
  it('keeps the prices the player shopped with', () => {
    const record = jobRecordFor(
      job(),
      plan('a'),
      [{ typeID: 34, quantity: 700, unitPrice: 5 }],
      list('a'),
      100
    );
    expect(record.materials).toEqual([{ typeID: 34, quantity: 700, unitPrice: 4 }]);
    expect(record.id).toBe('job-7');
  });
});
