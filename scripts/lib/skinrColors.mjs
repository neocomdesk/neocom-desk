const DISPLAY_GAMMA = 1 / 2.2;

const channel = (light) =>
  Math.round(Math.min(1, Math.max(0, light)) ** DISPLAY_GAMMA * 255)
    .toString(16)
    .padStart(2, '0');

const seen = ({ diffuse, fresnel }) =>
  `#${diffuse.map((value, i) => channel(Math.max(value, fresnel[i]))).join('')}`;

export function bakeSkinrColors(materials) {
  return Object.fromEntries(
    Object.entries(materials).flatMap(([id, material]) =>
      material.diffuse && material.fresnel ? [[id, seen(material)]] : []
    )
  );
}

export function bakeHullColors({ types, factions }, designs) {
  return Object.fromEntries(
    Object.entries(designs.types).flatMap(([typeId, order]) => {
      const materials = factions[types[typeId]?.[1]]?.materials;
      return materials ? [[typeId, seen(materials[designs.slots[order][0] - 1])]] : [];
    })
  );
}
