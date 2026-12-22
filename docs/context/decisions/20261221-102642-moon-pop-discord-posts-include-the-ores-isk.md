# Scope decisions — Moon pop Discord posts include the ore's ISK value

_Recorded 2026-12-21._

- **With the Install's `popOre` on, a pop post shows the ore names and one estimated ISK value for the whole chunk.** The user asked for it. This replaces "ISK is never shown" in the two Discord decisions of 2026-12-20; with `popOre` off, a post still shows neither. In-app Shared Pops are unchanged and show no ISK.
- **The value is every ore line's units at the Jita lowest sell price (Fuzzwork), of the raw ore.** It is not refined value or the corporation's tax price.
- **If any ore has no price, or the price call fails, the value line is left out** rather than understated. The post is not held back, since a pop post is sent once.

_Superseded in part by "Discord bot posts carry details in their own card" (2026-12-21): the post's link and details are on its card, not in the message text._
