# Scope decisions — Place Info PvP tab lists last week's attackers and kill locations (issue #7899)

_Recorded 2026-12-26 · issue #7899._

- **Three short lists: attacker ships, corporations and kill locations.** Top five each. No alliances or top pilots list.
- **One time window for all three: 1h, 24h, 7d, 30d, opening on 7d.** 7d is the `topLists` of the system stats
  response the tab already reads (checked on 2026-12-26 against every Tama kill of the week). 1h and 24h are counted
  from the day of kills the tab already loads. No 30d.
- All are the attackers' side, not the victims'. The profile and hour grid beside them stay all-time.
- **Counts, never shares.** One kill counts for each ship type, corporation and alliance on it, so the counts add
  up to more than the kills.
- **Only ships are listed as ships.** The lists also hold weapons; the bundled type data filters them out.
- **Asteroid belts and suns are left out of 1h and 24h locations**; the bundled map data does not name them.
- **Location names are plain text.** Only stations have Place Info, and a column is all links or none.
- **We never call anyone a resident or a place a camp.** The lists say where kills happened and who got them.
- A missing or changed list hides that list only.
