import { dataCard } from './cards.mjs';
import { pageCard } from './pages.mjs';
import { sources } from './sources.mjs';

const ICON = 'https://neocomdesk.com/icons/icon-192.png';
const PREVIEW_BOT =
  /discordbot|twitterbot|slackbot|facebookexternalhit|telegrambot|whatsapp|linkedinbot|mastodon|skypeuripreview/i;
const CARD_DEADLINE_MS = 6000;
const PILOT_TTL_S = 86400;
const CARD_TTL_S = 300;

const escapeAttr = (value) => value.replace(/[&<>"\n\r]/g, (c) => `&#${c.charCodeAt(0)};`);

function swap(html, attr, key, value) {
  const tag = new RegExp(`(<meta\\s+${attr}="${key}"\\s+content=")[^"]*(")`);
  return html.replace(tag, (_, open, close) => open + escapeAttr(value) + close);
}

export function rewrite(html, card) {
  let out = html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeAttr(card.title)}</title>`);
  out = swap(out, 'property', 'og:title', card.title);
  out = swap(out, 'property', 'og:description', card.description);
  out = swap(out, 'name', 'description', card.description);
  out = swap(out, 'property', 'og:image', card.image ?? ICON);
  out = swap(out, 'property', 'og:image:width', '128');
  out = swap(out, 'property', 'og:image:height', '128');
  out = swap(out, 'name', 'twitter:card', 'summary');
  return card.color ? swap(out, 'name', 'theme-color', card.color) : out;
}

async function liveCard(url, fetchFn, cache, now) {
  const load = dataCard(url, sources(fetchFn), now);
  if (!load) return null;
  const key = new Request(`https://card.invalid${url.pathname}${url.search}`);
  const hit = await cache?.match(key);
  if (hit) return hit.json();
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(resolve, CARD_DEADLINE_MS, null);
  });
  const card = await Promise.race([load().catch(() => null), deadline]);
  clearTimeout(timer);
  if (card) {
    const ttl = url.pathname.startsWith('/travel/pilot') ? PILOT_TTL_S : CARD_TTL_S;
    await cache?.put(key, Response.json(card, { headers: { 'cache-control': `max-age=${ttl}` } }));
  }
  return card;
}

export async function handleRequest(request, fetchFn = fetch, { cache, now = Date.now() } = {}) {
  const origin = await fetchFn(request);
  try {
    const url = new URL(request.url);
    const type = origin.headers.get('content-type') ?? '';
    if (!['GET', 'HEAD'].includes(request.method) || !type.includes('text/html')) return origin;
    if (![200, 404].includes(origin.status)) return origin;
    const page = pageCard(url.pathname);
    if (!page) return origin;

    const headers = new Headers(origin.headers);
    ['content-length', 'content-encoding', 'etag'].forEach((h) => headers.delete(h));
    const respond = (body) => new Response(body, { status: 200, headers });
    if (request.method === 'HEAD') return respond(null);

    const isBot = PREVIEW_BOT.test(request.headers.get('user-agent') ?? '');
    const html = await origin.clone().text();
    const card = (isBot && (await liveCard(url, fetchFn, cache, now).catch(() => null))) || page;
    return respond(rewrite(html, card));
  } catch {
    return origin;
  }
}
