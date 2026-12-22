# Scope decisions — link preview cards show only publicly readable data

_Recorded 2026-12-21._

- **A pasted link's card carries only what anyone holding the link could already read.** A card is built for whoever has the URL and cannot tell where it was posted, so corp, alliance and personal pages get a fixed title and line. Details for corp and alliance members travel in the Discord bot's own embed instead.
- **A survey card names a solar system, never the typed place.** Only a location id that resolves to a system is shown, because a location can name an exact spot.
- **A pilot card never guesses a threat level.** It uses the app's `threatVerdict`, is cached for a day, and leaves the line off when zKillboard cannot be read.
- **Every app page is routed to the Worker.** Supersedes, in `20261203-220715-link-previews-static-tags-plus-a-fitting-path.md`, the fitting-path-only route, the generic card for `/s/*` and the ban on a Firestore read for a card. The fitting name still stays off the card. In `20261207-054249-...`, the Worker now sets `theme-color` for a pilot card only, to colour the threat level, and page cards use a small thumbnail in place of the social card; the home page keeps it.
