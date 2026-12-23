const HIDDEN_BY_RADIX = 'data-aria-hidden';
const lifts = new WeakMap<Element, number>();

export function unhideAncestors(element: Element): () => void {
  const lifted: Element[] = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    if (!node.hasAttribute(HIDDEN_BY_RADIX)) continue;
    node.removeAttribute('aria-hidden');
    lifts.set(node, (lifts.get(node) ?? 0) + 1);
    lifted.push(node);
  }
  return () => {
    for (const node of lifted) {
      const left = (lifts.get(node) ?? 1) - 1;
      lifts.set(node, left);
      if (left === 0 && node.hasAttribute(HIDDEN_BY_RADIX))
        node.setAttribute('aria-hidden', 'true');
    }
  };
}
