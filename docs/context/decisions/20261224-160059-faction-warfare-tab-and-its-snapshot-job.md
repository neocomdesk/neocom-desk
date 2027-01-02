# Scope decisions — faction warfare tab and its snapshot job

_Recorded 2026-12-24._

- **Faction Warfare is a Travel tab, open to a Visitor.** Four cards pick one war, and everything below shows only that war, so a link or a stream view is about one thing.
- **Contested bars are neutral, not the holder's color.** A bar in the holder's color reads as the holder gaining. The holder is a dot beside the name.
- **The map ring rounds down to a quarter.** A closed ring means captured, so 99% shows three quarters. Only systems at 25% or more, or vulnerable, are named.
- **The chart draws only the leading side.** The two sides always add up to the same number, so a second line repeats the first.
- **Frontline, Command operations and Rearguard are worked out from gates.** ESI does not publish them. A system next to an enemy-held one is Frontline, and so is one with a gate to a region outside the warzone that belongs to the empire its holder is fighting (Alparena, while Caldari hold it, borders Placid); the region's owner is baked from the SDE into `starMap.json`. Nullsec never counts: the SDE gives Syndicate to the Caldari State, which would make Ienakkamon a Frontline whenever Gallente hold it, and that has not been seen in game. A system next to a Frontline system of its own side is Command operations, the rest are Rearguard.
- **The snapshot is saved by the lawless systems job.** That job already reads the insurgency feed on a 15 minute clock that Cloudflare keeps on time, so a second workflow would add a schedule and nothing else. Each half still publishes when the other fails.
- **The snapshots start at the first run.** The chart's held history is backfilled from EVE Ref (`20261224-185446`). The 24 h column stays hidden until there are 23 hours of snapshots, and the chart waits for a second day.
- **An insurgency may list fewer systems than the pirates need to win.** The feed really does this, so the page shows both numbers as published.
