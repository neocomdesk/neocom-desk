import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { db, type BuildPlanRecord } from '@/db';
import type { BlueprintCatalog } from './blueprintCatalog';
import type { JobCost, JobToPrice } from './jobCost';
import { LogJobsDialog } from './LogJobsDialog';

const CATALOG = {
  entries: [],
  typesById: {},
  byProductTypeID: new Map(),
  byBlueprintTypeID: new Map([
    [100, { productName: 'Rifter', blueprint: { products: [{ typeID: 200, quantity: 5 }] } }],
  ]),
} as unknown as BlueprintCatalog;

vi.mock('./blueprintCatalog', () => ({ loadBlueprintCatalog: async () => CATALOG }));

vi.mock('./JobCostPricer', () => ({
  jobCostKey: ({ jobId, plan, runs }: JobToPrice) => `${jobId}:${plan.id}:${runs}`,
  JobCostPricer: function Pricer({
    jobs,
    onPriced,
  }: {
    jobs: readonly JobToPrice[];
    onPriced: (costs: ReadonlyMap<string, JobCost>) => void;
  }) {
    useEffect(() => {
      onPriced(
        new Map(
          jobs.map((j) => [
            `${j.jobId}:${j.plan.id}:${j.runs}`,
            { materialCost: j.runs * 100, materials: [], reliable: true },
          ])
        )
      );
    }, [jobs, onPriced]);
    return null;
  },
}));

const PLAN: BuildPlanRecord = {
  id: 'plan-1',
  characterId: 91,
  name: 'Rifters',
  blueprintTypeID: 100,
  runs: 19,
  me: 0,
  te: 0,
  facility: 'npcStation',
  security: 'highsec',
  hubId: 'jita',
  updatedAt: 1,
};

const job = (jobId: number, runs: number) => ({
  job_id: jobId,
  runs,
  cost: 50,
  characterId: 91,
  blueprint_type_id: 100,
  product_type_id: 200,
});

beforeEach(async () => {
  await db.buildPlans.clear();
  await db.productionRuns.clear();
});

describe('LogJobsDialog', () => {
  it('logs every ticked job at once, each for its own runs', async () => {
    await db.buildPlans.add(PLAN);
    const onLogged = vi.fn();
    render(<LogJobsDialog jobs={[job(1, 7), job(2, 5)]} onLogged={onLogged} onClose={vi.fn()} />);

    await userEvent.click(await screen.findByRole('button', { name: 'Log 2 jobs' }));

    await waitFor(() => expect(onLogged).toHaveBeenCalledWith(2));
    const runs = (await db.productionRuns.toArray()).sort((a, b) => a.quantity - b.quantity);
    expect(runs.map((r) => [r.sourceJobId, r.quantity, r.materialCost, r.jobFee])).toEqual([
      [2, 25, 500, 50],
      [1, 35, 700, 50],
    ]);
  });

  it('leaves an unticked job unlogged', async () => {
    await db.buildPlans.add(PLAN);
    render(<LogJobsDialog jobs={[job(1, 7), job(2, 5)]} onLogged={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole('button', { name: 'Log 2 jobs' });

    await userEvent.click(screen.getByRole('checkbox', { name: /5 runs/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Log 1 job' }));

    await waitFor(async () => expect(await db.productionRuns.count()).toBe(1));
    expect((await db.productionRuns.toArray())[0].sourceJobId).toBe(1);
  });

  it('offers to create a plan for a job that has none, and will not log it meanwhile', async () => {
    render(<LogJobsDialog jobs={[job(1, 7)]} onLogged={vi.fn()} onClose={vi.fn()} />);

    expect(await screen.findByRole('button', { name: 'Create Build Plan' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log 0 jobs' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });
});
