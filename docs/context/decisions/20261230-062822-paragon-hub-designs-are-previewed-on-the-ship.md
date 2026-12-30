# Scope decisions — Paragon Hub designs are previewed on the ship, never saved

_Recorded 2026-12-30._

- **One switch in the SKIN panel, and only for a ship with designs on sale.** "SKINs" and "Paragon Hub (n)" share the
  panel, so there is no new button on the ring or the rail. A hull with no SKINs gets
  the full window's SKIN button from its designs, so for that hull alone the index is read as the window opens. A stale or unreadable index leaves the panel as it was.
- **A previewed design is not remembered.** It stays on through closing the panel and leaving the full window, and ends
  with the ship or the page. A listing can sell or end, so a saved one would dress the ship in something nobody can buy,
  and a player's design would become the hull's look by one tap meant as a glance. The saved SKIN is untouched, and is the
  first tile of the hub's grid.
- **No buy button.** Nothing outside the game can buy a design or open its listing. The strip under the grid says so.
- **A tile is the design's colours, not a render.** Bands follow the slots, main coat first; a pattern's material counts
  only when the design has that pattern. Where a design leaves the main coat alone, that band
  is the colour the ship itself has there. The other coats a design leaves get no band: the same few hull colours at the end
  of tile after tile read as part of the design. Neighbouring bands of one colour are one band.
- **The colours are baked into `public/data/skinrColors.json`, and each ship's own main colour into `hullColors.json`.** The SDE names SKINR materials but has no colour for
  them. The viewer's build has, but reading it in the app would mean parsing its 8 MB index a second time. Run
  `node scripts/hologram-skins/skinr-colors.mjs <build folder>` after each hologram build; a material the file lacks is
  left out of the tile. A colour is the larger of diffuse and fresnel per channel, as the ship is drawn. A ship without one gets a neutral colour.
- **Cheapest compares PLEX and ISK at the PLEX sell price.** Without that price, PLEX listings come first.
