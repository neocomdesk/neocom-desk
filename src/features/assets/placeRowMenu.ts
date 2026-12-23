import type { PinState } from '@/features/assets/stationPins';

export type PlaceMenuAction =
  'setWaypoint' | 'addWaypoint' | 'openInEve' | 'copyName' | 'rename' | 'linkPlanet' | 'togglePin';

export function placeMenuActions({
  kind,
  pinnable,
  renamable = false,
  linkable = false,
  resolved,
}: {
  kind: 'station' | 'container';
  pinnable: boolean;
  renamable?: boolean;
  linkable?: boolean;
  resolved: boolean;
}): PlaceMenuAction[] {
  const link = linkable ? (['linkPlanet'] as const) : [];
  if (!resolved) return [...link, 'copyName'];
  if (kind === 'container') return ['setWaypoint', 'addWaypoint', 'copyName'];
  return [
    'setWaypoint',
    'addWaypoint',
    'openInEve',
    'copyName',
    ...(renamable ? (['rename'] as const) : []),
    ...link,
    ...(pinnable ? (['togglePin'] as const) : []),
  ];
}

export function nextPinLabelKey(state: PinState): string {
  switch (state) {
    case 'unpinned':
      return 'assets.pin.pinCharacter';
    case 'character':
      return 'assets.pin.pinAccount';
    case 'account':
      return 'assets.pin.unpin';
  }
}
