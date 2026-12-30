# Scope decisions — Assets search is a table sorted nearest first

_Recorded 2026-12-29._

- **A search lists the nearest match first; All items lists by name.** "Where is my X" is mostly "which one is closest". An explicit sort is remembered and applies to both.
- **Security and jumps resolve for every location a search lists**, not only the rows in view: sorting by distance needs them all, and jumps come from the local stargate graph (`20261004-161245`), so there is no request per route. The location list still resolves only pinned, visible and open locations.
- **A ship's or container's value in search includes its contents.** The bare hull price made a fitted ship and an empty one look the same. The header total counts each stack once, even when a module and the ship holding it both match.
- **No grouping by station and no map.** Sorting by jumps, location or value answers the same questions.
- **The station name in a search row links to the pilot's assets there**, not Place Info, although the row has its own click: "what else do I have at that station" is the next question after "where is it".
- **A structure's place is read as a Character who has assets in it**, the active one first, so one only another Character can dock at still gets its security and jumps.
