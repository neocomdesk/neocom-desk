import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DAY_MS } from '@/lib/age';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { CorpVersus } from './CorpVersus';

const OURS = 98000001;
const THEIRS = 98000002;
const DAY = Date.parse('2026-12-03T00:00:00Z') / DAY_MS;

let ownId: number | null = OURS;
vi.mock('@/features/corp/owner', () => ({ useActiveCorporationId: () => ownId }));
const readGroupReport = vi.fn();
vi.mock('./groupReport', async (original) => ({
  ...(await original<typeof import('./groupReport')>()),
  readGroupReport: (kind: string, id: number) => readGroupReport(kind, id),
}));

const report = (over: Partial<KillGroupReport>): KillGroupReport => ({
  kills: [0, 0],
  losses: [0, 0],
  ships: [],
  systems: [],
  hours: new Array<number>(168).fill(1),
  victims: [],
  ...over,
});
const theirs = report({ kills: [1412, 9], losses: [80, 9], victims: [OURS, 4, DAY - 20] });

beforeEach(() => {
  ownId = OURS;
  readGroupReport.mockReset();
  readGroupReport.mockResolvedValue({
    report: report({ kills: [140, 9], losses: [31, 9], victims: [THEIRS, 12, DAY] }),
  });
});

const rowText = (name: string) =>
  [...screen.getByRole('rowheader', { name }).closest('tr')!.querySelectorAll('td')].map(
    (cell) => cell.textContent
  );

describe('CorpVersus', () => {
  it("sets your corporation's figures beside theirs", async () => {
    render(<CorpVersus theirs={theirs} groupId={THEIRS} memberIds={[]} />);
    expect(await screen.findByRole('table', { name: 'Against your corporation' })).toBeTruthy();
    expect(readGroupReport).toHaveBeenCalledWith('corporations', OURS);
    expect(rowText('Kills of the other, last 90 days')).toEqual(['12', '4']);
    expect(rowText('Kills, last 30 days')).toEqual(['140', '1,412']);
    expect(rowText('Losses, last 30 days')).toEqual(['31', '80']);
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(/Yours.*Theirs/);
  });

  it('shows nothing for your own corporation, your alliance, or without a corporation', () => {
    const { container, rerender } = render(
      <CorpVersus theirs={theirs} groupId={OURS} memberIds={[]} />
    );
    rerender(<CorpVersus theirs={theirs} groupId={99000001} memberIds={[OURS]} />);
    rerender(<CorpVersus theirs={theirs} groupId={99000001} memberIds={null} />);
    ownId = null;
    rerender(<CorpVersus theirs={theirs} groupId={THEIRS} memberIds={[]} />);
    expect(container.textContent).toBe('');
    expect(readGroupReport).not.toHaveBeenCalled();
  });

  it('names no busiest hour for a side with no kills or losses', async () => {
    const quiet = { ...theirs, hours: new Array<number>(168).fill(0) };
    render(<CorpVersus theirs={quiet} groupId={THEIRS} memberIds={[]} />);
    const label = (await screen.findByRole('img')).getAttribute('aria-label');
    expect(label).toContain('Yours: busiest');
    expect(label).not.toContain('Theirs: busiest');
  });

  it('shows nothing while either report has no list of kills', async () => {
    const { container } = render(
      <CorpVersus theirs={{ ...theirs, victims: undefined }} groupId={THEIRS} memberIds={[]} />
    );
    await waitFor(() => expect(readGroupReport).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
