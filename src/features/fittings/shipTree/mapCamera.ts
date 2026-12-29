import type { Camera, Size, ZoomBounds } from '@/engine/mapCamera';
import { CORVETTE_CLASS_ID, SHUTTLE_CLASS_ID } from '@/engine/shipTree/templates';
import type { ShipTreeNode } from '@/engine/shipTree/types';

export const MIN_ZOOM = 0.2;
export const MAX_ZOOM = 2.5;
export const FIT_FLOOR = 0.25;
const FOCUS_ZOOM = 0.8;
const FIT_PADDING = 40;
const OPENING_HEIGHT_FACTOR = 1.1;
const STARTER_CLASS_IDS: ReadonlySet<number> = new Set([CORVETTE_CLASS_ID, SHUTTLE_CLASS_ID]);

export function shipTreeZoomBounds(scale = 1): ZoomBounds {
  return { min: MIN_ZOOM * scale, max: MAX_ZOOM * scale };
}

function centreAt(world: Size, viewport: Size, z: number, leftInset: number): Camera {
  const width = viewport.width - leftInset;
  return {
    z,
    x: leftInset + (width - world.width * z) / 2,
    y: (viewport.height - world.height * z) / 2,
  };
}

export function fitCamera(world: Size, viewport: Size, leftInset = 0, scale = 1): Camera {
  const width = viewport.width - leftInset;
  const z = Math.max(
    FIT_FLOOR * scale,
    Math.min(
      scale,
      (width - FIT_PADDING) / world.width,
      (viewport.height - FIT_PADDING) / world.height
    )
  );
  return centreAt(world, viewport, z, leftInset);
}

export function initialCamera(world: Size, viewport: Size, leftInset = 0, scale = 1): Camera {
  return centreAt(world, viewport, scale, leftInset);
}

export function openingCamera(nodes: readonly ShipTreeNode[], viewport: Size, scale = 1): Camera {
  const first =
    nodes.find((n) => n.def.lane === 'main' && !STARTER_CLASS_IDS.has(n.def.id)) ?? nodes[0]!;
  const lowered = { width: viewport.width, height: viewport.height * OPENING_HEIGHT_FACTOR };
  return focusCamera(first, lowered, scale, scale);
}

export function focusCamera(
  node: ShipTreeNode,
  viewport: Size,
  currentZoom: number,
  scale = 1,
  rightInset = 0
): Camera {
  const z = Math.max(currentZoom, FOCUS_ZOOM * scale);
  return {
    z,
    x: (viewport.width - rightInset) / 2 - (node.x + node.w / 2) * z,
    y: viewport.height / 2 - (node.y + node.h / 2) * z,
  };
}

export interface CameraPlace {
  cx: number;
  cy: number;
  zoom: number;
}

export function cameraToPlace(cam: Camera, viewport: Size, scale = 1): CameraPlace {
  return {
    cx: (viewport.width / 2 - cam.x) / cam.z,
    cy: (viewport.height / 2 - cam.y) / cam.z,
    zoom: cam.z / scale,
  };
}

export function placeToCamera(place: CameraPlace, viewport: Size, scale = 1): Camera {
  const z = place.zoom * scale;
  return { z, x: viewport.width / 2 - place.cx * z, y: viewport.height / 2 - place.cy * z };
}
