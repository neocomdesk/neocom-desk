# Scope decisions — The details panel folds, and anyone may set a scan aside through the rules

_Recorded 2026-11-18._

- **`firestore.rules` now lets anyone create a `surveyIgnores` doc, not only a signed-in pilot,** as `surveyTax` and `surveyInfo` already do. The rules never could tell the owner, so this was always a UI guard; the worst a stranger with the link can do is hide a scan through the API, and the owner or starting device restores it (newer doc, never a delete). Not deployed by CI: the rules need deploying before a signed-out device's removal lands.
- **The Additional information panel folds for the pilot who edits it, and starts folded on a survey this device just started from `/survey` with no details.** There is nothing to read in an empty panel, and it pushes the chart and scans down. Any detail stored, or a survey this device did not start, opens it. Applying a template opens it, so the rows are there to settle. Readers' read-only panel does not fold.
- **`/survey` has its own tab title** ("Start a mining survey"), instead of falling through to "Page not found". The page always rendered; only the title was wrong.
