# Scope decisions — The Mercenary Den widget lives on the player Overview (issue #4791)

_Recorded 2026-10-23 · issue #4791._

- **The widget lives on the player Overview, not the Corp Board.** ESI serves
  dens per character only (no corporation route, no role), so a corp-wide den
  list cannot be read.

- **A Character with the den scope but not the operations scope** still lists
  its dens; the Operations column reads unknown (—), never "None".
