# Scope decisions — Place Info lists a system's planets one row each (issue #7753)

_Recorded 2026-12-22 · issue #7753._

- **Place Info's system view lists one row per planet** (name, type, diameter, raw resources of
  the type), full width under the header. This extends "planets by type" in
  `20261202-193936-place-info-shows-solar-systems-the-star-map.md`; the counts remain the
  fallback when the baked planet, radius or PI data can't be read. Baked data only. Distance
  from the star, moons, belts and per-planet richness stay out.
