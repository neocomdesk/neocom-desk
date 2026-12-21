export const NO_MENTIONS = { parse: [] as string[] };
const NAME_MAX = 60;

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
