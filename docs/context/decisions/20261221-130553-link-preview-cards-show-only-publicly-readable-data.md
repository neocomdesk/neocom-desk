# Scope decisions — link preview cards show only publicly readable data

_Recorded 2026-12-21._

- **A pasted link's card carries only what anyone holding the link could already read.** A card is built for whoever has the URL and cannot tell where it was posted, so corp, alliance and personal pages get a fixed title and line. Details for corp and alliance members travel in the Discord bot's own embed instead.
- **A survey card names a solar system, never the typed place.** Only a location id that resolves to a system is shown, because a location can name an exact spot.
- **A pilot card never guesses a threat level.** It uses the app's `threatVerdict`, is cached for a day, and leaves the line off when zKillboard cannot be read.
