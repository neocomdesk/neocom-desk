import { withoutViewedCharacter } from './viewedCharacter';

const ASSETS_ITEMS = '/assets/items';

export function returnPathAfterSwitch(from: string | undefined): string | null {
  if (!from) return null;
  const url = new URL(from, 'http://origin.invalid');
  if (url.pathname === '/characters') return null;
  const pathname = url.pathname.startsWith(`${ASSETS_ITEMS}/`) ? ASSETS_ITEMS : url.pathname;
  const search = withoutViewedCharacter(url.search).toString();
  return `${pathname}${search && `?${search}`}${url.hash}`;
}
