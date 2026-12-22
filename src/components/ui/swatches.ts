export const SWATCHES = [
  'blue',
  'violet',
  'pink',
  'orange',
  'gold',
  'lime',
  'green',
  'teal',
] as const;

export type Swatch = (typeof SWATCHES)[number];

export const SWATCH_TEXT_CLASS: Record<Swatch, string> = {
  blue: 'text-swatch-blue',
  violet: 'text-swatch-violet',
  pink: 'text-swatch-pink',
  orange: 'text-swatch-orange',
  gold: 'text-swatch-gold',
  lime: 'text-swatch-lime',
  green: 'text-swatch-green',
  teal: 'text-swatch-teal',
};

export const SWATCH_BG_CLASS: Record<Swatch, string> = {
  blue: 'bg-swatch-blue',
  violet: 'bg-swatch-violet',
  pink: 'bg-swatch-pink',
  orange: 'bg-swatch-orange',
  gold: 'bg-swatch-gold',
  lime: 'bg-swatch-lime',
  green: 'bg-swatch-green',
  teal: 'bg-swatch-teal',
};

export const SWATCH_HEX: Record<Swatch, string> = {
  blue: '#709cff',
  violet: '#db82ff',
  pink: '#ff7c9f',
  orange: '#ff9531',
  gold: '#c0a935',
  lime: '#c7de3d',
  green: '#7cb664',
  teal: '#48e9d1',
};

export function parseSwatch(raw: unknown): Swatch | null {
  return SWATCHES.find((swatch) => swatch === raw) ?? null;
}
