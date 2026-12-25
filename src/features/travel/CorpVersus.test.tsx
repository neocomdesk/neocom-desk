import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '@/i18n';
import { DAY_MS } from '@/lib/age';
import type { KillGroupReport } from '../../../functions/src/killIndexKeys';
import { CorpVersus } from './CorpVersus';
import { useOwnReport } from './useOwnReport';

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

function Versus(props: {
  theirs: KillGroupReport;
  groupId: number;
  memberIds: readonly number[] | null;
}) {
  const own = useOwnReport(props.groupId, props.memberIds);
  return own && <CorpVersus theirs={props.theirs} groupId={props.groupId} own={own} />;
}

const rowText = (name: string) =>
  [...screen.getByText(name).closest('tr')!.querySelectorAll('td')].map((cell) => cell.textContent);

describe('CorpVersus', () => {
  it('shows how often each side killed the other, and when last', async () => {
    render(<Versus theirs={theirs} groupId={THEIRS} memberIds={[]} />);
    expect(await screen.findByRole('table', { name: 'Against your corporation' })).toBeTruthy();
    expect(readGroupReport).toHaveBeenCalledWith('corporations', OURS);
    expect(rowText('Your kills of them')).toEqual(['Your kills of them', '12', '12/3/2026']);
    expect(rowText('Their kills of you')).toEqual(['Their kills of you', '4', '11/13/2026']);
  });

  it('shows nothing for your own corporation, your alliance, or without a corporation', () => {
    const { container, rerender } = render(
      <Versus theirs={theirs} groupId={OURS} memberIds={[]} />
    );
    rerender(<Versus theirs={theirs} groupId={99000001} memberIds={[OURS]} />);
    rerender(<Versus theirs={theirs} groupId={99000001} memberIds={null} />);
    ownId = null;
    rerender(<Versus theirs={theirs} groupId={THEIRS} memberIds={[]} />);
    expect(container.textContent).toBe('');
    expect(readGroupReport).not.toHaveBeenCalled();
  });

  it('shows nothing while either report has no list of kills', async () => {
    const { container } = render(
      <Versus theirs={{ ...theirs, victims: undefined }} groupId={THEIRS} memberIds={[]} />
    );
    await waitFor(() => expect(readGroupReport).toHaveBeenCalled());
    expect(container.textContent).toBe('');
  });
});
