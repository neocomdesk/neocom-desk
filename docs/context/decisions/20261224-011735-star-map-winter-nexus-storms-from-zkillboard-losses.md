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
- **A failed refresh keeps the last sightings, with their real age.** The page is meant to stay open on a stream, and
  one refused request should not blank it. With nothing read yet, the public map says the layer failed and offers Retry.
- **The newest sighting of each region is named at every zoom.** Dots alone do not tell a viewer where to fly, and naming
  every sighting hides the region names. Sightings over 12 hours old are not named.
- **The layer and the Find nearest kind exist only while the event runs.** A layer's `available()` drops it from Color
  by on the next load, an old link falls back to Security, and a page left open past the end shows no sightings. Another
  event needs a `WinterEvent` (`src/engine/starMap/gameEvents.ts`), a loader (`eventData.ts`), a layer file and a Find
  nearest kind.
- **It comes back by itself every winter.** CCP moves the dates each year (2023: 5 Dec to 4 Jan, 2024: 5 Dec to 7 Jan,
  2025: 9 Dec to 12 Jan, 2026: 8 Dec to 7 Jan), and no feed carries them. A year listed in `announced` uses its real
  dates. Any other year uses 5 December to 12 January, which covers those four, so it can show a few days early or late
  with an empty map. Add the year's dates once CCP announces them, and check for new event ship types.
- **It works logged out,** at `/share/map?colorBy=winterNexus`, so a stream or a shared link can show it. Find nearest stays on Travel › Map.
