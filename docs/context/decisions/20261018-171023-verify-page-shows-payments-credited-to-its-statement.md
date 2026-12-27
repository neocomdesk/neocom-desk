# Scope decisions — Verify page shows the payments credited (issue #4066)

_Recorded 2026-10-18 · issue #4066._

- **The allocation is mirrored in `functions/src/corpTaxBookEngine.ts`.** `functions/` cannot import `src/`, so the engine is copied there and pinned by `functionsMirror.test.ts`, like the other engine mirrors.
- **Dismissal credits on the verify read cover record and Miner scopes only.** Moon and Extraction dismissals need observed-row metadata the read does not load, so days dismissed by moon or Extraction can show payments allocated as if they were still owed. Revisit if officers use those scopes on billed days.
- **Names are optional on the notice.** The page reads `corporationName`, `minerName` and `refineryNames` when the issuing client stored them on the Late notice; otherwise it names the corporation from public ESI and shows "Refinery <id>". The guest has no session, so structure names cannot be looked up by the page.
- **A closed account is `miners/{id}.closedAt`.** The page prints a note when it is set.
- **The route is a public link route.** `/corp-tax-book/verify/:token` sits outside `RequireCharacter`, registers no service worker and skips the update wait, like `/s` and `/communities/join`. Analytics and Sentry report the route pattern, never the token.
