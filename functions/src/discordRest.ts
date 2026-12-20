import { isPlainRecord } from './guards.js';
import type { DiscordApp } from './discordApps.js';

export const DISCORD_API = 'https://discord.com/api/v10';
export const DISCORD_USER_AGENT = 'DiscordBot (https://neocomdesk.com, 1)';
const MAX_RATE_LIMIT_RETRIES = 2;
const MAX_WAIT_MS = 5_000;
const TIMEOUT_MS = 10_000;

export class DiscordApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | undefined,
    message: string
  ) {
    super(message);
  }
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
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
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
