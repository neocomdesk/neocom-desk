import { readCapped } from './shortLinkProxy.mjs';

export const DISCORD_PATH = '/discord';
export const DISCORD_FUNCTION_URL =
  'https://us-central1-neocom-desk.cloudfunctions.net/discordInteractions';
export const DISCORD_MAX_BODY_BYTES = 64 * 1024;
export const DISCORD_UPSTREAM_TIMEOUT_MS = 2_800;
export const DISCORD_DEFER_AFTER_MS = 2_000;
export const DISCORD_LATE_TIMEOUT_MS = 25_000;
export const DISCORD_API_URL = 'https://discord.com/api/v10';

const PING = 1;
const DEFERRED_EPHEMERAL = { type: 5, data: { flags: 64 } };
const FAILED_CONTENT = {
  content: 'Something went wrong. Try again in a minute.',
  allowed_mentions: { parse: [] },
};

const SIGNATURE_HEADERS = ['x-signature-ed25519', 'x-signature-timestamp'];

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...extra },
  });

const deferrableInteraction = (body) => {
  try {
    const { type, application_id: app, token } = JSON.parse(body);
    if (type === PING || !/^\d+$/.test(app) || typeof token !== 'string') return null;
    return { app, token };
  } catch {
    return null;
  }
};

async function editReply(upstreamCall, { app, token }, fetchFn) {
  let content = FAILED_CONTENT;
  try {
    const upstream = await upstreamCall;
    if (upstream.status === 202 || upstream.status === 401) return;
    if (upstream.ok) {
      const { data } = await upstream.json();
      content = Object.fromEntries(Object.entries(data).filter(([key]) => key !== 'flags'));
    }
  } catch {
    content = FAILED_CONTENT;
  }
  await fetchFn(
    `${DISCORD_API_URL}/webhooks/${app}/${encodeURIComponent(token)}/messages/@original`,
    {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'DiscordBot (https://neocomdesk.com, 1.0)',
      },
      body: JSON.stringify(content),
    }
  );
}

const relay = async (upstream) =>
  new Response(upstream.status === 202 ? null : await upstream.text(), {
    status: upstream.status,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
  });

export async function handleDiscordRequest(
  request,
  ctx,
  fetchFn = fetch,
  { timeoutMs = DISCORD_UPSTREAM_TIMEOUT_MS, deferAfterMs = DISCORD_DEFER_AFTER_MS } = {}
) {
  if (request.method !== 'POST') {
    return json(405, { error: 'use POST' }, { allow: 'POST' });
  }
  const body = await readCapped(request, DISCORD_MAX_BODY_BYTES);
  if (body === null) return json(413, { error: 'too large' });

  const headers = new Headers({ 'content-type': 'application/json' });
  for (const name of SIGNATURE_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  const interaction = deferrableInteraction(body);
  const upstreamCall = fetchFn(DISCORD_FUNCTION_URL, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(interaction ? DISCORD_LATE_TIMEOUT_MS : timeoutMs),
  });
  try {
    if (!interaction) return await relay(await upstreamCall);
    let timer;
    const late = new Promise((resolve) => {
      timer = setTimeout(resolve, deferAfterMs, null);
    });
    const upstream = await Promise.race([upstreamCall, late]).finally(() => clearTimeout(timer));
    if (upstream) return await relay(upstream);
  } catch {
    return json(502, { error: 'could not reach the bot' });
  }
  ctx.waitUntil(editReply(upstreamCall, interaction, fetchFn));
  return json(200, DEFERRED_EPHEMERAL);
}
