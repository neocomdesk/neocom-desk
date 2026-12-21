export const NO_MENTIONS = { parse: [] as string[] };
const NAME_MAX = 60;

export const EMBED_COLORS = { fleetOp: 0x57c7f4, srp: 0xe0a84e, pop: 0x7fbf6a, loss: 0xf0454b };
const EMBED_TITLE_MAX = 256;
const EMBED_FIELD_MAX = 1024;
const EMBED_FIELDS_MAX = 25;
const EMBED_TOTAL_MAX = 6000;

export interface DiscordEmbed {
  title: string;
  url: string;
  color: number;
  fields: { name: string; value: string; inline: boolean }[];
  thumbnail?: { url: string };
}

export const typeImage = (typeId: number, kind: 'render' | 'icon'): string =>
  `https://images.evetech.net/types/${typeId}/${kind}?size=128`;

export function discordEmbed(card: {
  title: string;
  url: string;
  color: number;
  fields: readonly (readonly [name: string, value: string])[];
  thumbnail?: string | null;
}): DiscordEmbed {
  const title = card.title.slice(0, EMBED_TITLE_MAX);
  let room = EMBED_TOTAL_MAX - title.length;
  const fields: DiscordEmbed['fields'] = [];
  for (const [name, raw] of card.fields) {
    const value = raw.slice(0, EMBED_FIELD_MAX);
    if (!value || fields.length >= EMBED_FIELDS_MAX || name.length + value.length > room) continue;
    room -= name.length + value.length;
    fields.push({ name, value, inline: true });
  }
  return {
    title,
    url: card.url,
    color: card.color,
    fields,
    ...(card.thumbnail ? { thumbnail: { url: card.thumbnail } } : {}),
  };
}

export interface DiscordMessage {
  content: string;
  embeds: DiscordEmbed[];
}

export interface DiscordPostExtra {
  components?: unknown[];
  embeds?: DiscordEmbed[];
}

export interface DiscordPostBody {
  content: string;
  allowed_mentions: { parse: string[] };
}

export const postBody = (content: string): DiscordPostBody => ({
  content: content.slice(0, 1900),
  allowed_mentions: NO_MENTIONS,
});

export function cleanName(raw: string): string {
  return raw
    .replace(/[\\*_~`|>@#<[\]()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX);
}

export function formatIsk(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return 'unpriced';
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B ISK`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M ISK`;
  if (abs >= 1e3) return `${Math.round(value / 1e3)}K ISK`;
  return `${Math.round(value)} ISK`;
}

export const stamp = (ms: number, style: 'F' | 'f' | 'R'): string =>
  `<t:${Math.floor(ms / 1000)}:${style}>`;
