export const DISCORD_PATH = '/discord';
export const DISCORD_FUNCTION_URL =
  'https://us-central1-neocom-desk.cloudfunctions.net/discordInteractions';
export const DISCORD_MAX_BODY_BYTES = 64 * 1024;
export const DISCORD_UPSTREAM_TIMEOUT_MS = 2_800;

const SIGNATURE_HEADERS = ['x-signature-ed25519', 'x-signature-timestamp'];

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...extra },
  });

export async function handleDiscordRequest(
  request,
  fetchFn = fetch,
  timeoutMs = DISCORD_UPSTREAM_TIMEOUT_MS
) {
  if (request.method !== 'POST') {
    return json(405, { error: 'use POST' }, { allow: 'POST' });
  }
  if (Number(request.headers.get('content-length')) > DISCORD_MAX_BODY_BYTES) {
    return json(413, { error: 'too large' });
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > DISCORD_MAX_BODY_BYTES) return json(413, { error: 'too large' });

  const headers = new Headers({ 'content-type': 'application/json' });
  for (const name of SIGNATURE_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  try {
    const upstream = await fetchFn(DISCORD_FUNCTION_URL, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    return new Response(await upstream.text(), {
      status: upstream.status,
      headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' },
    });
  } catch {
    return json(502, { error: 'could not reach the bot' });
  }
}
