import { describe, expect, it } from 'vitest';
import { jobRunRecord } from './jobRunLog';

const job = { job_id: 7, runs: 3, characterId: 91, product_type_id: 200 };

describe('jobRunRecord', () => {
  it('logs the units the job made against the chosen plan, tied to the job', () => {
    expect(
      jobRunRecord(
        job,
        { id: 'plan-1', characterId: 91 },
        5,
        { materialCost: 1200, jobFee: 300 },
        1000,
        'run-1'
      )
    ).toEqual({
      id: 'run-1',
      characterId: 91,
      buildPlanId: 'plan-1',
      productTypeID: 200,
      quantity: 15,
      materialCost: 1200,
      jobFee: 300,
      totalCost: 1500,
      loggedAt: 1000,
      updatedAt: 1000,
      sourceJobId: 7,
    });
  });
});
