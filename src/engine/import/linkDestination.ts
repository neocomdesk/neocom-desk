import { isFittingLink } from '@/engine/fittings/linkLoader';
import { isZkillboardFightLink } from '@/engine/losses/battleLink';

export function linkDestination(text: string): 'battle' | 'fitting' | null {
  if (isZkillboardFightLink(text)) return 'battle';
  return isFittingLink(text) ? 'fitting' : null;
}
