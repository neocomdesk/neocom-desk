import type { AppRoutePath } from './routeScopes';

const PITCH_FAMILIES: Readonly<Record<string, string>> = {
  overview: 'overview',
  skills: 'skills',
  characters: 'characters',
  assets: 'assets',
  mail: 'mail',
  calendar: 'calendar',
  clones: 'clones',
  contacts: 'contacts',
  mining: 'mining',
  wallet: 'wallet',
  'employment-history': 'employment',
  alerts: 'alerts',
  communities: 'communities',
  fleets: 'fleets',
  srp: 'srp',
  corp: 'corporation',
  vetting: 'vetting',
};

export function visitorPitchKey(path: AppRoutePath): string {
  const family = PITCH_FAMILIES[path.split('/')[1]];
  return family ? `visitor.pitch.${family}` : 'visitor.pageNeedsLogin';
}
