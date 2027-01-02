import { toScreen, type Camera, type Insets, type Size } from './camera';
import type { StarMapModel } from './model';

export const HIT_RADIUS_PX = 14;

export function nearestPoint<P extends { x: number; y: number }>(
  points: readonly P[],
  cam: Camera,
  px: number,
  py: number,
  radiusPx = HIT_RADIUS_PX
): P | null {
  let best: P | null = null;
  let bestD = radiusPx * radiusPx;
  for (const s of points) {
    const p = toScreen(cam, s);
    const d = (p.x - px) ** 2 + (p.y - py) ** 2;
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

export function nearestSystem(
  systems: readonly { id: number; x: number; y: number }[],
  cam: Camera,
  px: number,
  py: number,
  radiusPx = HIT_RADIUS_PX
): number | null {
  return nearestPoint(systems, cam, px, py, radiusPx)?.id ?? null;
}

export function regionAtCentre(
  model: Pick<StarMapModel, 'systems'>,
  cam: Camera,
  size: Size,
  cover: Pick<Insets, 'bottom' | 'right'>
): number | null {
  const x = (size.width - cover.right) / 2;
  const y = (size.height - cover.bottom) / 2;
  return nearestPoint(model.systems, cam, x, y, Infinity)?.regionId ?? null;
}

export interface LabelBox {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function boxAt<B extends LabelBox>(boxes: readonly B[], px: number, py: number): B | null {
  return boxes.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) ?? null;
}

export function labelAt(boxes: readonly LabelBox[], px: number, py: number): number | null {
  return boxAt(boxes, px, py)?.id ?? null;
}
