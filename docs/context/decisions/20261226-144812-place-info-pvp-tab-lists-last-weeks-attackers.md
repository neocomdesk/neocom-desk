# Scope decisions — Place Info PvP tab lists last week's attackers and kill locations (issue #7899)

_Recorded 2026-12-26 · issue #7899._

- **Four short lists: attacker ships, corporations, alliances and kill locations.** Top five each, from the
  `topLists` of the system stats response the tab already reads. No top pilots list.
- **They cover the last 7 days, and each says so.** Checked on 2026-12-26 against every Tama kill of the week:
  the counts match, and they are the attackers' side, not the victims'. The profile and hour grid beside them stay all-time.
- **Counts, never shares.** One kill counts for each ship type, corporation and alliance on it, so the counts add
  up to more than the kills.
- **Only ships are listed as ships.** zKillboard's list also holds weapons; the bundled type data filters them out.
- **Location names are plain text.** Only stations have Place Info, and a column is all links or none.
- **We never call anyone a resident or a place a camp.** The lists say where kills happened and who got them.
- A missing or changed list hides that list only.
