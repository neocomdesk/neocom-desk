import { isPlainRecord } from './guards.js';
import type { DiscordApp } from './discordApps.js';
import { postBody, type DiscordPostExtra } from './discordFormat.js';
import { sleep as defaultSleep } from './sleep.js';

export const DISCORD_API = 'https://discord.com/api/v10';
export const DISCORD_USER_AGENT = 'DiscordBot (https://neocomdesk.com, 1)';
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_WAIT_MS = 5_000;
const TIMEOUT_MS = 10_000;
const DMS_CLOSED = [50007, 50278];

export class DiscordApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    message: string
  ) {
    super(message);
  }
}

export type DiscordRest = (
  app: DiscordApp,
  method: string,
  path: string,
  body?: unknown
) => Promise<unknown>;

export type DiscordLog = (message: string, data?: Record<string, unknown>) => void;

export interface DiscordBot {
  apps: readonly DiscordApp[];
  rest: DiscordRest;
  log: DiscordLog;
}

export type DiscordFailure = 'gone' | 'denied' | 'dm-closed' | 'other';

export const statusOf = (err: unknown): number | undefined =>
  err instanceof DiscordApiError ? err.status : undefined;

export function discordFailure(err: unknown): DiscordFailure {
  if (!(err instanceof DiscordApiError)) return 'other';
  if (err.code !== undefined && DMS_CLOSED.includes(err.code)) return 'dm-closed';
  if (err.status === 404) return 'gone';
  if (err.status === 403) return 'denied';
  return 'other';
}

export interface DiscordRestOptions {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

async function readBody(res: Response): Promise<unknown> {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function discordRequest(
  app: DiscordApp,
  method: string,
  path: string,
  body?: unknown,
  options: DiscordRestOptions = {}
): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    const res = await fetchImpl(`${DISCORD_API}${path}`, {
      method,
      headers: {
        Authorization: `Bot ${app.botToken}`,
        'User-Agent': DISCORD_USER_AGENT,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const parsed = await readBody(res);
    if (res.ok) return parsed;
    const record = isPlainRecord(parsed) ? parsed : {};
    if (res.status === 429 && attempt < MAX_RATE_LIMIT_RETRIES) {
      const header = Number(res.headers.get('retry-after'));
      const body = Number(record.retry_after);
      const seconds = Number.isFinite(body) ? body : Number.isFinite(header) ? header : 1;
      if (seconds * 1000 <= MAX_WAIT_MS) {
        await sleep(seconds * 1000);
        continue;
      }
    }
    throw new DiscordApiError(
      res.status,
      typeof record.code === 'number' ? record.code : undefined,
      typeof record.message === 'string' ? record.message : `Discord answered ${res.status}`
    );
  }
}

export async function sendDirectMessage(
  deps: Pick<DiscordBot, 'rest'>,
  app: DiscordApp,
  userId: string,
  content: string,
  knownChannelId?: string
): Promise<string> {
  let channelId = knownChannelId;
  if (channelId === undefined) {
    const channel = await deps.rest(app, 'POST', '/users/@me/channels', { recipient_id: userId });
    channelId = isPlainRecord(channel) && typeof channel.id === 'string' ? channel.id : undefined;
    if (channelId === undefined) throw new Error('Discord opened no DM channel');
  }
  await deps.rest(app, 'POST', `/channels/${channelId}/messages`, postBody(content));
  return channelId;
}

export type SendOutcome = 'sent' | 'channel-gone' | 'failed';

export async function postMessage(
  deps: Pick<DiscordBot, 'rest' | 'log'>,
  app: DiscordApp,
  channelId: string,
  content: string,
  extra: DiscordPostExtra = {}
): Promise<{ outcome: SendOutcome; messageId?: string }> {
  try {
    const sent = await deps.rest(app, 'POST', `/channels/${channelId}/messages`, {
      ...postBody(content),
      ...extra,
    });
    return {
      outcome: 'sent',
      ...(isPlainRecord(sent) && typeof sent.id === 'string' ? { messageId: sent.id } : {}),
    };
  } catch (err) {
    const failure = discordFailure(err);
    deps.log('Discord message not sent', { channelId, status: statusOf(err) });
    return { outcome: failure === 'gone' || failure === 'denied' ? 'channel-gone' : 'failed' };
  }
}

export async function sendMessage(...args: Parameters<typeof postMessage>): Promise<SendOutcome> {
  return (await postMessage(...args)).outcome;
}
