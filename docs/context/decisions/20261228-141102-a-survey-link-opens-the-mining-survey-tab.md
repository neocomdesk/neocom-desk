# Scope decisions — A Survey link opens the Mining Survey tab, not a share page

_Recorded 2026-12-28._

- **`/s/<id>` for a Survey redirects to `/mining/survey?survey=<id>`; there is no Survey share page.** The tab is open to visitors, so a second page was a copy to keep in step. The link becomes the opener's tracked Survey. Short links and their format are unchanged.
- **The tab needs no mining ledger permission** (`SCOPE_FREE_PATHS`), so a signed-in pilot who never granted it can still open a link a fleet mate sent.
- **The Survey's owner and the device that started it manage it on the tab**: they set scans aside and edit Additional information, signed in or not. Everyone else reads it.
- **A different field pasted by anyone who is not the owner starts a new Survey at once**, visitors included, since starting one needs no login.
