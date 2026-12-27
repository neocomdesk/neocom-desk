# Scope decisions — Market Data table: station name only

_Recorded 2026-09-08._

- **The Market Data order book's Location column shows the station name and
  nothing else.** It used to trail "· System (0.9)", but an EVE station name
  already contains its system ("Jita IV - Moon 4 - Caldari Navy Assembly
  Plant"), so every row repeated a word the eye had just read. The
  station-filter banner above the tables now names the station the same way.
  This rules out the system and security appearing anywhere in the scanned
  table; the full "Station · System (sec)" form is kept only where a location
  is pasted or exported rather than scanned — `OrderRowContextMenu`'s copy
  action and `orderBookCsv`.
