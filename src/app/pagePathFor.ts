import { matchPath } from 'react-router-dom';
import { LANGUAGE_HOMES } from '@/i18n/languages';
import { ROUTE_REQUIREMENTS } from './routeScopes';
import { tabbedPagePathFor } from './pageTabs';

const STATIC_ROUTE_PATTERNS = ['/', '/login', '/callback', '/error'] as const;
const KNOWN_ROUTE_PATTERNS = [
  ...STATIC_ROUTE_PATTERNS,
  ...LANGUAGE_HOMES.map(({ route }) => route),
  ...Object.keys(ROUTE_REQUIREMENTS),
];

export function pagePathFor(pathname: string): string {
  const tabbed = tabbedPagePathFor(pathname);
  if (tabbed !== null) return tabbed;
  const pattern = KNOWN_ROUTE_PATTERNS.find((candidate) => matchPath(candidate, pathname));
  return pattern ?? '/*';
}
