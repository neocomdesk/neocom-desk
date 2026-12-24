# Scope decisions — Battle reports: a Travel tab, one link per fight, three sides at most

_Recorded 2026-12-24._

- **A Battle Report is a tab in Travel, named Battles, not a new section.** A fight happens in a place, next to Route Safety, the Map and Pilot Lookup.
- **One link per fight: `/battle/<System>/<YYYY-MM-DD-HHMM>` in EVE time.** The page shows the system and everyone involved, so a fight needs no alliance or corporation links. Any minute of the fight opens it. No ids of ours and nothing stored.
- **Three Sides at most.** A Side gets a column. The two biggest that fought each other come first. A group that fought both becomes the third when it has at least 3 pilots and a tenth of everyone there. Everyone else is in Others, which counts towards the totals and opens to list each group with its losses.
- **Sides are worked out from who shot whom, by alliance, or corporation without one.** Shooting the same ship together pulls two groups together; shooting each other pushes them apart four times as hard, so one friendly-fire kill does not split groups that shared more than four kills. An NPC corporation never links two fights; its pilots do.
- **Edited sides live in the link only (`sides=`).** They change the editor's view and what they share, marked "Sides edited", with the original one click away. Nobody can change the report another person opens.
- **A fight ends after 20 quiet minutes.** Kills by people who share no group with the fight are left out, even in the same system.
- **Read from our kill store, then zKillboard.** The store keeps 90 days; older fights come from zKillboard's related kills, which cover about an hour either side.
- **A link names a minute, not a kill.** Two unrelated fights in one system in the same minute open the one with the costlier loss.
- **Left for later: a list of the biggest battles.** It needs its own summary file. Until then the bare tab opens a fight from a kill link.
