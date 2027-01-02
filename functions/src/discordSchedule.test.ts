import { describe, expect, it, vi } from 'vitest';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { DISCORD_JOBS, HOURLY_DISCORD_JOBS, runDiscordSchedule } from './discordSchedule.js';

const deps = {} as DiscordFeedDeps;

describe('runDiscordSchedule', () => {
  const jobs = [
    { name: 'first', run: vi.fn(async () => ({ sent: 1 })) },
    {
      name: 'broken',
      run: vi.fn(async (): Promise<object> => {
        throw new Error('down');
      }),
    },
    { name: 'last', run: vi.fn(async () => ({ sent: 2 })) },
  ];
  const hourlyJobs = [{ name: 'hourly', run: vi.fn(async () => ({})) }];

  it('runs every job in order and a failing one never stops the rest', async () => {
    const info = vi.fn();
    const error = vi.fn();
    await runDiscordSchedule(deps, { hourly: false, info, error, jobs, hourlyJobs });
    expect(info.mock.calls).toEqual([
      ['first finished', { sent: 1 }],
      ['last finished', { sent: 2 }],
    ]);
    expect(error).toHaveBeenCalledWith('broken failed', { error: 'Error: down' });
    expect(hourlyJobs[0]!.run).not.toHaveBeenCalled();
  });

  it('adds the hourly jobs after the rest on the hourly tick', async () => {
    const info = vi.fn();
    await runDiscordSchedule(deps, { hourly: true, info, error: vi.fn(), jobs, hourlyJobs });
    expect(info.mock.calls.map(([message]) => message)).toEqual([
      'first finished',
      'last finished',
      'hourly finished',
    ]);
  });

  it('keeps the job order dispatchProjections ran before, role sync hourly', () => {
    expect(DISCORD_JOBS.map((job) => job.name)).toEqual([
      'Discord kill feed',
      'Discord pop posts',
      'Discord timer reminders',
      'Discord DMs',
      'Discord Fleet Op reminders',
      'Discord weekly digest',
      'Discord channel alerts',
    ]);
    expect(HOURLY_DISCORD_JOBS.map((job) => job.name)).toEqual([
      'Discord role sync',
      'Discord price zone alerts',
    ]);
  });
});
