export const NEARBY_TAB = 'nearby';
export type KillmailView = 'killmail' | typeof NEARBY_TAB;

export function killmailView(tab: string | null): KillmailView {
  return tab === NEARBY_TAB ? NEARBY_TAB : 'killmail';
}
