import { describe, expect, it } from 'vitest';
import { labelAt, nearestPoint, regionAtCentre } from './hitTest';
import type { MapSystem } from './model';

const systems = [
  { id: 1, x: 0, y: 0 },
  { id: 2, x: 10, y: 0 },
];

describe('nearestPoint', () => {
  it('picks the closest system on screen within the radius', () => {
    const cam = { x: 100, y: 100, z: 2 };
    expect(nearestPoint(systems, cam, 108, 101)?.id).toBe(1);
    expect(nearestPoint(systems, cam, 115, 100)?.id).toBe(2);
  });

  it('finds nothing when the pointer is over empty space', () => {
    expect(nearestPoint(systems, { x: 0, y: 0, z: 1 }, 200, 200)).toBeNull();
    expect(nearestPoint(systems, { x: 0, y: 0, z: 1 }, 0, 20, 14)).toBeNull();
  });
});

describe('regionAtCentre', () => {
  const model = {
    systems: [
      { id: 1, x: 0, y: 0, regionId: 10 },
      { id: 2, x: 100, y: 0, regionId: 11 },
    ] as unknown as MapSystem[],
  };
  const size = { width: 400, height: 300 };
  const open = { bottom: 0, right: 0 };

  it('names the region of the system nearest the centre, however far away it is', () => {
    expect(regionAtCentre(model, { x: 200, y: 150, z: 1 }, size, open)).toBe(10);
    expect(regionAtCentre(model, { x: 110, y: 150, z: 1 }, size, open)).toBe(11);
    expect(regionAtCentre(model, { x: -5000, y: 0, z: 1 }, size, open)).toBe(11);
  });

  it('reads the centre of the part a panel leaves uncovered', () => {
    const cam = { x: 120, y: 150, z: 1 };
    expect(regionAtCentre(model, cam, size, open)).toBe(11);
    expect(regionAtCentre(model, cam, size, { bottom: 0, right: 160 })).toBe(10);
  });

  it('names nothing on an empty map', () => {
    expect(regionAtCentre({ systems: [] }, { x: 0, y: 0, z: 1 }, size, open)).toBeNull();
  });
});

describe('labelAt', () => {
  const boxes = [
    { id: 10, x: 50, y: 40, w: 80, h: 20 },
    { id: 11, x: 200, y: 40, w: 60, h: 20 },
  ];

  it('names the label whose box holds the point, edges included', () => {
    expect(labelAt(boxes, 60, 50)).toBe(10);
    expect(labelAt(boxes, 130, 60)).toBe(10);
    expect(labelAt(boxes, 230, 45)).toBe(11);
  });

  it('finds nothing between or outside the boxes', () => {
    expect(labelAt(boxes, 150, 50)).toBeNull();
    expect(labelAt(boxes, 60, 61)).toBeNull();
    expect(labelAt([], 60, 50)).toBeNull();
  });
});
