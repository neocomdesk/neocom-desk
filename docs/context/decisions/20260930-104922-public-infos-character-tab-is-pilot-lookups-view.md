# Scope decisions — Public Info's Character tab is Pilot Lookup's view

_Recorded 2026-09-30._

- **The Public Info Modal shows a character with Pilot Lookup's view
  (`features/travel/PilotProfileView.tsx`), not its own summary.** One view of a character, wherever it's
  opened: identity, zKillboard stats, ships, and recent kills and losses with expandable fits.
- **The view has no "Public Info" link**: in the modal it would link to itself, and on Pilot Lookup it would
  only open the same view over the page (removed at Shawn's call after #2361).
- **A character's corporation and alliance follow the live affiliation** (`loadPilotProfile`), not the cached
  public record (`STALE_AFTER.static`).
- **The dialog is `wide`** for a player character, corporation or alliance, and the view is lazy-loaded because
  its fits pull in Fittings while the modal is mounted app-wide.
- **The modal closes when its pathname changes**, so Open in Fittings from a
  killmail fit lands on Fittings rather than under the dialog. A query-only
  change (a page syncing filters to the URL) leaves it open.
