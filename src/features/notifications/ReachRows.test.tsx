import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from '@/i18n';
import { DAY_MS } from '@/lib/age';
import { useNotificationPreferences, DEFAULT_NOTIFICATION_PREFERENCES } from './preferencesStore';
import {
  useDailyDigestSupported,
  useProjectionUploadedAt,
  useTestPushSupported,
} from './pushReach';
import type { PushState } from './pushState';
import { ReachRows } from './ReachRows';

const push = vi.hoisted(() => ({ value: { kind: 'on' } as PushState }));
vi.mock('./useDevicePushState', () => ({ useDevicePushState: () => push.value }));
vi.mock('./webPush', () => ({ enableWebPush: vi.fn(async () => ({ permission: 'granted' })) }));

const LOGIN = 'Closed: attacks, war, mail, nearby';
const TIMED = 'Closed: things with a known time';
const SERVER = 'Closed: prices, communities, claims';

beforeEach(async () => {
  vi.stubGlobal('Notification', { permission: 'granted' });
  push.value = { kind: 'on' };
  await i18n.changeLanguage('en');
  useNotificationPreferences.setState({ value: DEFAULT_NOTIFICATION_PREFERENCES, hydrated: true });
  useProjectionUploadedAt.setState({ value: 0, hydrated: true });
  useTestPushSupported.setState({ value: false, hydrated: true });
  useDailyDigestSupported.setState({ value: true, hydrated: true });
});

function show(loggedIn = 3, waiting: number[] = []) {
  const onLogIn = vi.fn();
  const onManageLogins = vi.fn();
  render(
    <ReachRows
      loggedIn={loggedIn}
      total={3}
      waiting={waiting}
      onLogIn={onLogIn}
      onManageLogins={onManageLogins}
    />
  );
  return { onLogIn, onManageLogins };
}

const toggle = (name: string) => screen.getByRole('switch', { name });
const pathsOff = () => useNotificationPreferences.getState().value.pathsOff ?? [];

describe('ReachRows', () => {
  it('switches one path off and on without touching the others', async () => {
    show();
    await userEvent.click(toggle(TIMED));
    expect(pathsOff()).toEqual(['timed']);
    expect(toggle(TIMED)).not.toBeChecked();
    expect(toggle(SERVER)).toBeChecked();
    expect(toggle(LOGIN)).toBeChecked();
    await userEvent.click(toggle(TIMED));
    await waitFor(() => expect(pathsOff()).toEqual([]));
  });

  it('keeps per-event choices when a path is switched off', async () => {
    const perCharacter = { 1: { newMail: { browser: false, feed: true } } };
    useNotificationPreferences.setState({
      value: { ...DEFAULT_NOTIFICATION_PREFERENCES, perCharacter },
      hydrated: true,
    });
    show();
    await userEvent.click(toggle(SERVER));
    expect(useNotificationPreferences.getState().value.perCharacter).toEqual(perCharacter);
  });

  it('makes the waiting login count a link that logs those characters in', async () => {
    const { onLogIn, onManageLogins } = show(1, [2, 3]);
    await userEvent.click(screen.getByRole('button', { name: '2 need a login' }));
    expect(onLogIn).toHaveBeenCalledWith([2, 3]);
    await userEvent.click(screen.getByRole('button', { name: '1 of 3 characters logged in' }));
    expect(onManageLogins).toHaveBeenCalled();
  });

  it('turns quiet time on in the row and then shows its times', async () => {
    show();
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
    await userEvent.click(toggle('Quiet time'));
    expect(await screen.findByLabelText('From')).toHaveValue('22:00');
    expect(screen.getByRole('checkbox', { name: 'Let attacks through' })).not.toBeChecked();
    await userEvent.click(toggle('Quiet time'));
    expect(screen.queryByLabelText('From')).not.toBeInTheDocument();
  });

  it('claims no coverage time before a full upload', () => {
    show();
    expect(screen.queryByText(/Covered until|Coverage ended/)).not.toBeInTheDocument();
  });

  it('keeps the timed row switchable once the coverage has run out', async () => {
    useProjectionUploadedAt.setState({ value: Date.now() - 4 * DAY_MS, hydrated: true });
    show();
    expect(screen.getByText(/Coverage ended/)).toBeInTheDocument();
    await userEvent.click(toggle(TIMED));
    expect(pathsOff()).toEqual(['timed']);
  });

  it('turns on only the row clicked when pop-ups were off altogether', async () => {
    useNotificationPreferences.setState({
      value: { ...DEFAULT_NOTIFICATION_PREFERENCES, browserEnabled: false },
      hydrated: true,
    });
    push.value = { kind: 'off', reason: 'deviceToggleOff' };
    show();
    await userEvent.click(toggle('While the app is open'));
    await waitFor(() => expect(pathsOff()).toEqual(['timed', 'login', 'server']));
    expect(useNotificationPreferences.getState().value.browserEnabled).toBe(true);
  });
});

describe('daily summary row', () => {
  it('turns on, shows its fields, and turns off with the last category', async () => {
    show();
    expect(toggle('Daily summary')).not.toBeChecked();
    expect(screen.queryByText('Industry jobs completed')).toBeNull();

    await userEvent.click(toggle('Daily summary'));
    expect(await screen.findByText(/Next summary/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Industry jobs completed' }));
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Planetary extraction cycles ended' })
    );
    await waitFor(() => expect(toggle('Daily summary')).not.toBeChecked());
  });

  it('shows the deferred time after Quiet Time', () => {
    useNotificationPreferences.setState({
      value: {
        ...DEFAULT_NOTIFICATION_PREFERENCES,
        dailyDigest: { enabled: true, hour: 8, events: ['industryJobComplete'] },
        quietTime: {
          enabled: true,
          start: '07:00',
          end: '09:00',
          allowAttacks: false,
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        },
      },
    });
    show();
    expect(screen.getByText(/Next summary .*9:00/)).toBeInTheDocument();
  });

  it('is hidden while push is on and the server cannot summarize', () => {
    useDailyDigestSupported.setState({ value: false });
    show();
    expect(screen.queryByRole('switch', { name: 'Daily summary' })).toBeNull();
  });
});

describe('daily summary and a turned-off channel', () => {
  it('never turns the known-time pushes back on', () => {
    useNotificationPreferences.setState({
      value: { ...DEFAULT_NOTIFICATION_PREFERENCES, pathsOff: ['timed'] },
    });
    show();
    expect(screen.queryByRole('switch', { name: 'Daily summary' })).toBeNull();
    expect(screen.getByText(/Turn on .* first/)).toBeInTheDocument();
  });
});
