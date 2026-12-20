import { isPlainRecord } from './guards.js';

export interface DiscordApp {
  id: string;
  publicKey: string;
  botToken: string;
}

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
    const { id, publicKey, botToken } = entry;
    if (typeof id !== 'string' || !id) return [];
    if (typeof publicKey !== 'string' || typeof botToken !== 'string') return [];
    return [{ id, publicKey, botToken }];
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
