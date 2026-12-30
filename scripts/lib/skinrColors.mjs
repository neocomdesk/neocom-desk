const DISPLAY_GAMMA = 1 / 2.2;

const channel = (light) =>
  Math.round(Math.min(1, Math.max(0, light)) ** DISPLAY_GAMMA * 255)
    .toString(16)
    .padStart(2, '0');

export function bakeSkinrColors(materials) {
  return Object.fromEntries(
    Object.entries(materials).flatMap(([id, { diffuse, fresnel }]) =>
      diffuse && fresnel
        ? [[id, `#${diffuse.map((value, i) => channel(Math.max(value, fresnel[i]))).join('')}`]]
        : []
    )
  );
}
