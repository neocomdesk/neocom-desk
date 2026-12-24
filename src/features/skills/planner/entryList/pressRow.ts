import type { MouseEvent } from 'react';

export function pressRow(toggle: () => void) {
  return (event: MouseEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    if (!event.currentTarget.contains(target)) return;
    if (target.closest('a, button, [tabindex]')) return;
    toggle();
  };
}
