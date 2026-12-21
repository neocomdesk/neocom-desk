import type { DiscordApp } from './discordApps.js';
import type { DiscordInstall, DiscordRoleKey } from './discordInstallModel.js';
import { roleChanges } from './discordLinkRoles.js';
import { discordFailure, sendMessage, statusOf, type DiscordBot } from './discordRest.js';

export type DiscordMemberDeps = Pick<DiscordBot, 'rest' | 'log'>;

export async function noteOfficers(
  deps: DiscordMemberDeps,
  app: DiscordApp,
  install: DiscordInstall,
  content: string
): Promise<void> {
  const channel = install.channels.officer;
  if (!channel) {
    deps.log('Discord officer note had no channel', { guildId: install.guildId });
    return;
  }
  await sendMessage(deps, app, channel, content);
}

export type StepOutcome = 'done' | 'denied' | 'failed';

export async function memberStep(
  deps: DiscordMemberDeps,
  guildId: string,
  step: () => Promise<unknown>
): Promise<StepOutcome> {
  try {
    await step();
    return 'done';
  } catch (err) {
    deps.log('Discord member update failed', { guildId, status: statusOf(err) });
    return discordFailure(err) === 'denied' ? 'denied' : 'failed';
  }
}

const worst = (outcomes: readonly StepOutcome[]): StepOutcome =>
  outcomes.includes('denied') ? 'denied' : outcomes.includes('failed') ? 'failed' : 'done';

export async function setRoles(
  deps: DiscordMemberDeps,
  app: DiscordApp,
  install: DiscordInstall,
  discordUserId: string,
  role: DiscordRoleKey | null
): Promise<StepOutcome> {
  const member = `/guilds/${install.guildId}/members/${discordUserId}`;
  const { add, remove } = roleChanges(install.roles, role);
  const steps = [
    ...add.map((id) => () => deps.rest(app, 'PUT', `${member}/roles/${id}`)),
    ...remove.map((id) => () => deps.rest(app, 'DELETE', `${member}/roles/${id}`)),
  ];
  return worst(await Promise.all(steps.map((step) => memberStep(deps, install.guildId, step))));
}
