import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import i18n from '@/i18n';
import { DAY_MS } from '@/lib/age';
import { useProjectionUploadedAt, useTestPushSupported } from './pushReach';
import { ReachRows } from './ReachRows';

const push = vi.hoisted(() => ({ kind: 'on' as const }));
vi.mock('./useDevicePushState', () => ({ useDevicePushState: () => push }));

beforeEach(async () => {
  await i18n.changeLanguage('en');
  useProjectionUploadedAt.setState({ value: 0, hydrated: true });
  useTestPushSupported.setState({ value: false, hydrated: true });
});

function row(title: string): string {
  return screen.getByText(title).closest('li')?.textContent ?? '';
}

describe('ReachRows', () => {
  it.each([
    [0, 0, 'Off'],
    [0, 3, '3 need a login'],
    [1, 2, '2 need a login'],
    [3, 0, 'On'],
  ])('with %i of 3 logged in and %i waiting, the login row says %s', (loggedIn, needs, status) => {
    render(<ReachRows loggedIn={loggedIn} total={3} needsLogin={needs} />);
    expect(row('Closed: attacks, war, mail, nearby').endsWith(status)).toBe(true);
  });

  it('claims no coverage time before a full upload', () => {
    render(<ReachRows loggedIn={3} total={3} needsLogin={0} />);
    expect(row('Closed: things with a known time')).not.toMatch(/Covered until|Coverage ended/);
  });

  it('turns the timed row off once the coverage has run out', () => {
    useProjectionUploadedAt.setState({ value: Date.now() - 4 * DAY_MS, hydrated: true });
    render(<ReachRows loggedIn={3} total={3} needsLogin={0} />);
    const timed = row('Closed: things with a known time');
    expect(timed).toContain('Coverage ended');
    expect(timed.endsWith('Off')).toBe(true);
  });
});
