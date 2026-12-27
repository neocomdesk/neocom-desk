# Scope decisions — Alerts bell, Pilot Lookup back under Travel

_Recorded 2026-10-09._

The rail had 17 destinations under four headings and five of them expanded
into tabs, which is a lot to choose from. Regrouping and folding groups were
rejected (relabeling, and nesting inside nesting). These keep the page list
and cut what is on screen.

- **Alerts leaves the rail for a bell in the page header, on every page.** It
  shows the unread count and renders nothing at all when there are no alerts, so
  a phone header with other icons in the corner stays clear. The Alerts page is
  still a route, reachable from the bell and Ctrl K.
- **Pilot Lookup becomes a Travel tab again, and the Intel group goes.**
  Supersedes the "Pilot Lookup becomes its own page" half of
  `20261002-145653-lp-store-under-market-pilot-lookup-its-own`; its reasons
  (nobody looks for it under Travel, an Intel heading over one item) are gone
  with the heading, and Ctrl K makes it findable. Travel moves
  to the end of the Progression group. `/pilot-lookup` redirects to the Travel
  tab. A group heading with no visible item is not drawn.
