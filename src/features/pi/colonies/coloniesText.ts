import { planColonyAnchor } from '../planAdviceModel';

export function planColonyHref(name: string | null, planetId: number): string {
  return `/planetary-industry/plan#${planColonyAnchor(name, planetId)}`;
}
