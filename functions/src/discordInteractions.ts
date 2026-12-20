import { isPlainRecord } from './guards.js';
import { discordApp, type DiscordApp } from './discordApps.js';
import { verifyDiscordSignature } from './discordSignature.js';

export const InteractionType = { Ping: 1, Command: 2, Component: 3, ModalSubmit: 5 } as const;
export const ResponseType = { Pong: 1, Message: 4, DeferredMessage: 5 } as const;
export const EPHEMERAL = 64;

export interface Interaction {
  type: number;
  application_id: string;
  guild_id?: string;
  member?: { user?: { id?: string } };
  user?: { id?: string };
  token?: string;
  data?: { name?: string; custom_id?: string };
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

const quiet = (content: string): InteractionResponse => ({
  type: ResponseType.Message,
  data: { content, flags: EPHEMERAL },
});

function customIdKey(customId: string | undefined): string {
  return (customId ?? '').split(':')[0] ?? '';
}

export async function answerInteraction(
  request: SignedRequest,
  apps: readonly DiscordApp[],
  handlers: InteractionHandlers,
  onError: (err: unknown) => void = () => undefined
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
  const app = discordApp(apps, parsed.application_id);
  if (!app || !verifyDiscordSignature(app.publicKey, timestamp, rawBody, signature)) {
    return unauthorized();
  }
  const interaction = parsed as unknown as Interaction;
  if (interaction.type === InteractionType.Ping) {
    return { status: 200, body: { type: ResponseType.Pong } };
  }
  const handler =
    interaction.type === InteractionType.Command
      ? handlers.commands?.[interaction.data?.name ?? '']
      : interaction.type === InteractionType.Component
        ? handlers.components?.[customIdKey(interaction.data?.custom_id)]
        : interaction.type === InteractionType.ModalSubmit
          ? handlers.modals?.[customIdKey(interaction.data?.custom_id)]
          : undefined;
  if (!handler) return { status: 200, body: quiet('That is not available yet.') };
  try {
    return { status: 200, body: await handler(interaction, app) };
  } catch (err) {
    onError(err);
    return { status: 200, body: quiet('Something went wrong. Try again in a minute.') };
  }
}
