import { isPlainRecord } from './guards.js';

export interface DiscordApp {
  id: string;
  publicKey: string;
  botToken: string;
  appUrl?: string;
}

const APP_URL = /^https:\/\/[a-z0-9.-]+(:[0-9]+)?\/?$/i;

export function parseDiscordApps(raw: string | undefined): DiscordApp[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.flatMap((entry): DiscordApp[] => {
    if (!isPlainRecord(entry)) return [];
    const { id, publicKey, botToken, appUrl } = entry;
    if (typeof id !== 'string' || !id) return [];
    if (typeof publicKey !== 'string' || typeof botToken !== 'string') return [];
    return [
      {
        id,
        publicKey,
        botToken,
        ...(typeof appUrl === 'string' && APP_URL.test(appUrl)
          ? { appUrl: appUrl.replace(/\/$/, '') }
          : {}),
      },
    ];
  });
}

export function findDiscordApp(
  apps: readonly DiscordApp[],
  applicationId: unknown
): DiscordApp | null {
  return typeof applicationId === 'string'
    ? (apps.find((app) => app.id === applicationId) ?? null)
    : null;
}

export const DEFAULT_APP_URL = 'https://neocomdesk.com';

export const appUrlOf = (app: DiscordApp): string =>
  app.appUrl ?? process.env.APP_URL ?? DEFAULT_APP_URL;
