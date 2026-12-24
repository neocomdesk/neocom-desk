import { TRAVEL_TABS } from '@/app/pageTabs';
import { battleSlug } from '@/engine/losses/battleLink';
import { tabPath } from '@/lib/pageTabs';

export const BATTLES_PATH = tabPath(TRAVEL_TABS, 'battles');

export function battlePath(systemName: string, time: number): string {
  return `${BATTLES_PATH}/${battleSlug(systemName, time)}`;
}
