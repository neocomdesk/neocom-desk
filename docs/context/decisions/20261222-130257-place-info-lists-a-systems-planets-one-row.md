# Scope decisions — Place Info's system view splits into tabs, planets included (issue #7753)

_Recorded 2026-12-22 · issue #7753, redesigned with the owner in review of PR #7768._

- **Four tabs: Overview, PvP, Stations, Planets.** Ten sections on one page buried the ones a
  pilot opens it for. Danger comes first: Overview opens with Activity, then Yours here,
  Neighbours and Cost index, and PvP is the second tab. The open tab is in the address
  (`infoTab`), so Back returns to it.
- **Overview gets no PvP summary lines.** Activity already says how hot the system is; solo
  share and the last loss stay on PvP.
- **View route, Show on map and Avoid move into ⋮** beside Open in EVE, as the Star Map
  panel keeps its ⋮ beside Close. An avoided system still says so in the header line. This supersedes
  "Show on map and Avoid sit beside Set destination" in
  `20261206-003826-place-info-solar-system-view-reads-live-activity.md`.
- **Kills are shown by weekday and hour**, not by hour alone. zKillboard sends both. It sends a
  day with quiet hours as an object, not a list, which the old reader dropped.
- **Solo share is never paired with a gang share.** zKillboard's solo and gang ratios do not add
  up to 100, so the bar shows solo alone, beside the average gang size.
- **Stations are a table against their services from `lg`, cards below it.** Every station shows,
  with owner and agents: the six-row cap is gone. The service chips are the column heads and
  still filter. This supersedes "a filter, not a pill on every row" in the same decision.
- **Planets are drawn in orbit order, then grouped by type**, because every planet of a type
  yields the same raw resources. Drawn size follows diameter by its square root, so it ranks
  planets and is not to scale; the diameter is printed. The type counts remain the fallback when
  the baked planet, radius or PI data can't be read. Distance from the star, moons, belts and
  per-planet richness stay out.
- **When both zKillboard reads fail, PvP says so once**, with one Try again for both.
