import { isPlainRecord } from './guards.js';
import { findDiscordApp, type DiscordApp } from './discordApps.js';
import { verifyDiscordSignature } from './discordSignature.js';

export const InteractionType = {
  Ping: 1,
  Command: 2,
  Component: 3,
  Autocomplete: 4,
  ModalSubmit: 5,
} as const;
export const ResponseType = { Pong: 1, Message: 4, DeferredMessage: 5, Autocomplete: 8 } as const;
export const EPHEMERAL = 64;
export const TIMESTAMP_WINDOW_SECONDS = 300;

export interface InteractionOption {
  name: string;
  value?: string | number | boolean;
  focused?: boolean;
  options?: InteractionOption[];
}

export interface Interaction {
  type: number;
  id?: string;
  application_id: string;
  guild_id?: string;
  channel_id?: string;
  channel?: { type?: number };
  app_permissions?: string;
  member?: {
    permissions?: string;
    nick?: string | null;
    user?: { id?: string; username?: string; global_name?: string | null };
  };
  user?: { id?: string; username?: string; global_name?: string | null };
  token?: string;
  message?: { id?: string; embeds?: unknown[] };
  data?: { name?: string; custom_id?: string; options?: InteractionOption[] };
}

export type InteractionResponse = {
  type: number;
  data?: Record<string, unknown>;
  followUp?: () => Promise<InteractionResponse>;
};
export type InteractionHandler = (
  interaction: Interaction,
  app: DiscordApp
) => Promise<InteractionResponse>;

export interface InteractionHandlers {
  commands?: Record<string, InteractionHandler>;
  autocomplete?: Record<string, InteractionHandler>;
  components?: Record<string, InteractionHandler>;
  modals?: Record<string, InteractionHandler>;
}

export function subcommandHandler(
  subcommands: Record<string, InteractionHandler>
): InteractionHandler {
  return async (interaction, app) => {
    const name = interaction.data?.options?.[0]?.name ?? '';
    const handler = Object.hasOwn(subcommands, name) ? subcommands[name] : undefined;
    return handler ? handler(interaction, app) : ephemeralReply('That is not available yet.');
  };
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

export type InteractionRest = (
  app: DiscordApp,
  method: string,
  path: string,
  body?: unknown
) => Promise<unknown>;

export interface AnswerOptions {
  onError?: (err: unknown) => void;
  nowSeconds?: number;
  rest?: InteractionRest;
}

const unauthorized = (): Answer => ({ status: 401, body: { error: 'invalid request signature' } });

export const ephemeralReply = (
  content: string,
  extra: Record<string, unknown> = {}
): InteractionResponse => ({
  type: ResponseType.Message,
  data: { content, flags: EPHEMERAL, allowed_mentions: { parse: [] }, ...extra },
});

export const choicesReply = (choices: { name: string; value: string }[]): InteractionResponse => ({
  type: ResponseType.Autocomplete,
  data: { choices },
});

export const deferReply = (work: () => Promise<InteractionResponse>): InteractionResponse => ({
  type: ResponseType.DeferredMessage,
  data: { flags: EPHEMERAL },
  followUp: work,
});

const FAILED_REPLY = 'Something went wrong. Try again in a minute.';

async function settle(
  response: InteractionResponse,
  onError: (err: unknown) => void
): Promise<InteractionResponse> {
  if (!response.followUp) return response;
  try {
    return await settle(await response.followUp(), onError);
  } catch (err) {
    onError(err);
    return ephemeralReply(FAILED_REPLY);
  }
}

async function answerLater(
  response: InteractionResponse,
  interaction: Interaction,
  app: DiscordApp,
  rest: InteractionRest,
  onError: (err: unknown) => void
): Promise<Answer> {
  const { type, data } = response;
  try {
    await rest(app, 'POST', `/interactions/${interaction.id}/${interaction.token}/callback`, {
      type,
      data,
    });
  } catch (err) {
    onError(err);
    return { status: 200, body: await settle(response, onError) };
  }
  const content = Object.fromEntries(
    Object.entries((await settle(response, onError)).data ?? {}).filter(([key]) => key !== 'flags')
  );
  await rest(
    app,
    'PATCH',
    `/webhooks/${app.id}/${interaction.token}/messages/@original`,
    content
  ).catch(onError);
  return { status: 202, body: null };
}

function findHandler(
  interaction: Interaction,
  handlers: InteractionHandlers
): InteractionHandler | undefined {
  const { type, data } = interaction;
  if (type === InteractionType.Command) return handlers.commands?.[data?.name ?? ''];
  if (type === InteractionType.Autocomplete) return handlers.autocomplete?.[data?.name ?? ''];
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
  options: AnswerOptions = {}
): Promise<Answer> {
  const onError = options.onError ?? (() => undefined);
  const nowSeconds = options.nowSeconds ?? Date.now() / 1000;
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
  if (!handler) {
    const body =
      interaction.type === InteractionType.Autocomplete
        ? choicesReply([])
        : ephemeralReply('That is not available yet.');
    return { status: 200, body };
  }
  let response: InteractionResponse;
  try {
    response = await handler(interaction, app);
  } catch (err) {
    onError(err);
    return { status: 200, body: ephemeralReply(FAILED_REPLY) };
  }
  if (response.followUp && options.rest && interaction.id && interaction.token) {
    return answerLater(response, interaction, app, options.rest, onError);
  }
  return { status: 200, body: await settle(response, onError) };
}
