const CHANNELS = ['r', 'g', 'b'];
const COLORS = ['colorPrimary', 'colorSecondary', 'colorHull', 'colorWindow'];

const hex = (color) =>
  `#${CHANNELS.map((c) =>
    Math.round(Math.min(1, Math.max(0, color[c])) * 255)
      .toString(16)
      .padStart(2, '0')
  ).join('')}`;

export function bakeSkinSwatches(skinMaterials, materialSets) {
  const sets = new Map(materialSets.map((set) => [set._key, set]));
  const out = {};
  for (const { materialSetID } of skinMaterials) {
    const set = sets.get(materialSetID);
    if (set && COLORS.every((name) => set[name]))
      out[materialSetID] = COLORS.map((name) => hex(set[name]));
  }
  return out;
}
