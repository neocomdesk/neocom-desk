# Scope decisions — Stream mode hides controls and login prompts for the news show

_Recorded 2026-12-24._

- **`?embed=1` is one mode for being on air, not an embed widget.** It exists so the Neocom Desk
  News stream can show our own pages full screen. It is not linked from the UI and has no setting.
- **Hiding happens in the shared primitives.** A viewer can't click, so `Button`, `IconButton`,
  `Tabs`, `PageHeader`, `SignInCard` and `EveSsoButton` all take `stream:hidden`, and a new page is
  clean on air without its own work. A page only hides what those primitives can't know about.
- **A failed or empty read shows nothing.** `EmptyState`, `LiveNote` and `role="alert"` hide too:
  an error on air is worse than a blank frame, and the show checks its data first.
- **Logged out, not a mocked account.** Every page the show opens works for a Visitor, and a real
  account would put private data on air. A mocked account waits until a page that needs one is worth
  showing.
- **Set once per page load, on `<html>`, before first paint.** The mode survives an in-app redirect
  that drops the parameter, and the login bar never flashes. A redirect that rewrites the whole
  query (`?fit=` to `?f=`) still puts `embed=1` back, so a reload on air stays in the mode.
- **The frame leaves room for the show's own graphics**: its name above and its caption below. The
  measurements live at the end of `src/styles/index.css`.
