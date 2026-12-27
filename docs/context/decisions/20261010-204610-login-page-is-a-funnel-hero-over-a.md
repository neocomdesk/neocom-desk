# Scope decisions — Login page hero over a grid of question tiles

_Recorded 2026-10-10._

- **The trust section is unchanged.** A Stripe-style permissions list was considered and left out: it would restate the five writes and the scope list a third time, and the e2e disclosure spec pins their current wording.
- **Nine captures are deleted** (`desktop-lp-store`, `-calendar`, `-contracts`, `-pi-plan`, `phone-overview`, `-alerts`, `-wallet`, `-price-history`, `-survey`); ten remain. The page uses "log in", never "sign in" (`loginWording.test.ts`).
- **Not validated.** The layout follows 2026 SaaS landing patterns and a Mobbin review of about ten reference pages; there is no conversion data. Judge it by login-button clicks before and after.
- **Selecting a tile picture enlarges it, with a magnifier badge as the at-rest cue** (§6c cue vocabulary), because a phone has no cursor to show it.
