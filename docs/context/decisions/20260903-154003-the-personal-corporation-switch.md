# Scope decisions (round 38) — the Personal / Corporation switch

_Recorded 2026-09-03._

- **Corp data is fetched only when a page asks for it.** `useCorpSnapshot`
  is inert while its key is null, so a visit that never asks for corp data
  never touches the role-gated, rate-limited corp endpoints. This is also what
  gives each side its own `DataAgeBadge` value for free: the two results are
  separate, have different cache windows, and must never share one badge.
- **A 403 on a corp endpoint is the in-game role gate, and never a re-login
  prompt.** Every other data module takes the shared `isAuthFailure`, which
  counts 401 and 403 alike; `features/corp/corpAuthFailure.ts` subtracts the
  403 for corp reads only. Re-authing cannot change an in-game role, so a
  `ReauthBanner` over it is the failure `ScopeGate.tsx` warns about made
  routine. A 401 still counts.
- **The corp wallet journal caches per division.** ESI publishes no
  all-divisions journal and the seven are separately role-gated in game, so the
  division is part of the `corpCacheKey` — without it the seven would overwrite
  each other in one row and a division switch would show the previous one's
  entries.
