import { isPlainRecord } from './guards.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import { verifyDiscordSignature } from './discordSignature.js';

export const InteractionType = { Ping: 1, Command: 2, Component: 3, ModalSubmit: 5 } as const;
export const ResponseType = { Pong: 1, Message: 4, DeferredMessage: 5 } as const;
export const EPHEMERAL = 64;
export const TIMESTAMP_WINDOW_SECONDS = 300;

export interface InteractionOption {
  name: string;
  value?: string | number | boolean;
  options?: InteractionOption[];
}

export interface Interaction {
  type: number;
  application_id: string;
  guild_id?: string;
  channel_id?: string;
  member?: {
    permissions?: string;
    nick?: string | null;
    user?: { id?: string; username?: string; global_name?: string | null };
  };
  user?: { id?: string };
  token?: string;
  data?: { name?: string; custom_id?: string; options?: InteractionOption[] };
}

export type InteractionResponse = { type: number; data?: Record<string, unknown> };
export type InteractionHandler = (
  interaction: Interaction,
  app: DiscordApp
) => Promise<InteractionResponse>;

export interface InteractionHandlers {
  commands?: Record<string, InteractionHandler>;
  components?: Record<string, InteractionHandler>;
  modals?: Record<string, InteractionHandler>;
}

export interface SignedRequest {
  rawBody: string;
  signature: string | undefined;
  timestamp: string | undefined;
}

export interface Answer {
  status: number;
  body: unknown;
}

const unauthorized = (): Answer => ({ status: 401, body: { error: 'invalid request signature' } });

export const ephemeralReply = (
  content: string,
  extra: Record<string, unknown> = {}
): InteractionResponse => ({
  type: ResponseType.Message,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] }, ...extra },
});

function findHandler(
  interaction: Interaction,
  handlers: InteractionHandlers
): InteractionHandler | undefined {
  const { type, data } = interaction;
  if (type === InteractionType.Command) return handlers.commands?.[data?.name ?? ''];
  if (type === InteractionType.Component)
    return handlers.components?.[customIdKey(data?.custom_id)];
  if (type === InteractionType.ModalSubmit) return handlers.modals?.[customIdKey(data?.custom_id)];
  return undefined;
}

function customIdKey(customId: string | undefined): string {
  return (customId ?? '').split(':')[0] ?? '';
}

export async function answerInteraction(
  request: SignedRequest,
  apps: readonly DiscordApp[],
  handlers: InteractionHandlers,
  onError: (err: unknown) => void = () => undefined,
  nowSeconds: number = Date.now() / 1000
): Promise<Answer> {
  const { rawBody, signature, timestamp } = request;
  if (!signature || !timestamp) return unauthorized();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return unauthorized();
  }
  if (!isPlainRecord(parsed)) return unauthorized();
  const app = findDiscordApp(apps, parsed.application_id);
  if (!app || !verifyDiscordSignature(app.publicKey, timestamp, rawBody, signature)) {
    return unauthorized();
  }
  if (!(Math.abs(nowSeconds - Number(timestamp)) <= TIMESTAMP_WINDOW_SECONDS)) {
    return unauthorized();
  }
  if (typeof parsed.type !== 'number') return unauthorized();
  const interaction = parsed as unknown as Interaction;
  if (interaction.type === InteractionType.Ping) {
    return { status: 200, body: { type: ResponseType.Pong } };
  }
  const handler = findHandler(interaction, handlers);
  if (!handler) return { status: 200, body: ephemeralReply('That is not available yet.') };
  try {
    return { status: 200, body: await handler(interaction, app) };
  } catch (err) {
    onError(err);
    return { status: 200, body: ephemeralReply('Something went wrong. Try again in a minute.') };
  }
}
