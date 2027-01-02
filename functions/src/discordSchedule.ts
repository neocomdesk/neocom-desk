import { runChannelAlerts } from './discordAlertRun.js';
import { runDiscordDms } from './discordDms.js';
import { runFleetOpReminders } from './discordFleetOpPost.js';
import { runKillFeed } from './discordOfficerRun.js';
import type { DiscordFeedDeps } from './discordOfficerPost.js';
import { runPopPosts } from './discordPopRun.js';
import { runDiscordRoleSync } from './discordRoleSync.js';
import { runTimerReminders } from './discordStructureRun.js';
import { runWeeklyDigest } from './discordWeeklyDigest.js';
import { runDiscordZoneAlertsJob } from './discordZoneAlerts.js';

export interface DiscordJob {
  name: string;
  run: (deps: DiscordFeedDeps) => Promise<object>;
}

export const DISCORD_JOBS: readonly DiscordJob[] = [
  { name: 'Discord kill feed', run: runKillFeed },
  { name: 'Discord pop posts', run: runPopPosts },
  { name: 'Discord timer reminders', run: runTimerReminders },
  { name: 'Discord DMs', run: runDiscordDms },
  { name: 'Discord Fleet Op reminders', run: runFleetOpReminders },
  { name: 'Discord weekly digest', run: runWeeklyDigest },
  { name: 'Discord channel alerts', run: runChannelAlerts },
];

export const HOURLY_DISCORD_JOBS: readonly DiscordJob[] = [
  { name: 'Discord role sync', run: runDiscordRoleSync },
  { name: 'Discord price zone alerts', run: runDiscordZoneAlertsJob },
];

type ScheduleLog = (message: string, data: Record<string, unknown>) => void;

export async function runDiscordSchedule(
  deps: DiscordFeedDeps,
  options: {
    hourly: boolean;
    info: ScheduleLog;
    error: ScheduleLog;
    jobs?: readonly DiscordJob[];
    hourlyJobs?: readonly DiscordJob[];
  }
): Promise<void> {
  const every = options.jobs ?? DISCORD_JOBS;
  const jobs = options.hourly ? [...every, ...(options.hourlyJobs ?? HOURLY_DISCORD_JOBS)] : every;
  for (const job of jobs) {
    try {
      options.info(`${job.name} finished`, { ...(await job.run(deps)) });
    } catch (error) {
      options.error(`${job.name} failed`, { error: String(error) });
    }
  }
}
