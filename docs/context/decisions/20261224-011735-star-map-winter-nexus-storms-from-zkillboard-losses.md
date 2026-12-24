# Scope decisions — Star map winter nexus storms from zkillboard losses

_Recorded 2026-12-24._

- **Storm positions are read from losses, because nothing publishes them.** ESI has no storm route, CCP names no
  systems, and EVE-Scout lists only the metaliminal storms. The event's Sansha ships appear as attackers on public
  killmails and only fly inside its storms, so a system where one destroyed a ship in the last 24 hours had a storm.
- **It shows where losses were seen, never a storm's centre or edge.** Storms move, and a guessed centre could send a
  pilot to the wrong system (same rule as Incursion roles, `20261201-180908`). A system with no loss says "No loss
  seen", not "no storm". Colour is the age of the latest loss: under 3 hours, 3 to 12, 12 to 24.
- **One zKillboard query, not one per ship type.** All 13 event ships fly under True Power (1000162); the query is that
  corporation's last day, filtered to those types. zKillboard refuses several ids in one request. Kept 5 minutes in
  memory and shared by the layer and Find nearest.
- **The DarkCity ships (GRYLA, LPLUDI, Poki SW-600) are left out.** They fly under another faction, which needs a
  second query, for about 30 losses a week against 1,500.
- **The layer and the Find nearest kind exist only while the event runs.** A layer's `available()` drops it from Color
  by, and an old link falls back to Security. A later event is another `GameEvent` in
  `src/engine/starMap/gameEvents.ts` and a layer file.
- **It works logged out,** at `/share/map?colorBy=winterNexus`, so a stream or a shared link can show it.
