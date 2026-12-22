# Scope decisions — Extractor alert offer on the PI Colonies tab (issue #7702)

_Recorded 2026-12-22 · issue #7702._

- **The Colonies tab offers the extractor alert in one row after the colony list.** It is part of
  the page, not an onboarding banner, so 20260915-174844 and 20261027-174631 stand.
- **It shares the bell explainer's answered state**, so a device is asked once. The state is read
  live, so an answer in another tab removes the row.
- **The copy promises closed-app delivery after the browser permission alone.** Extractor expiry
  is a timed push built from the uploaded projection and needs no EVE login. This departs from
  issue #7702, which said alerts arrive only while the app is open. The row therefore offers no
  EVE login; the bell's existing closed-app offer still follows a grant.
- **Usage:** `extractor_alert_offer` counts `shown` (once per page load, not for the iPhone install row, which cannot be accepted), `accepted` (permission
  granted) and `dismissed`.
