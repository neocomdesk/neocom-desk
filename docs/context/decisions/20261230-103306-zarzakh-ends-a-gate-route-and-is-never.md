# Scope decisions — Zarzakh ends a gate route and is never passed through (issue #7967)

_Recorded 2026-12-30 · issue #7967._

- **Zarzakh can start or end a gate route, never be passed through.** The Emanation Lock only lets a pilot leave by the gate they came in through, and the game autopilot stopped routing through it in September 2024. The rule lives in the shared route search, so every route, jump count and nearby-system measure inherits it. ESI `/route/` still passes through, so it is not a reference here.
- **CCP's own gate distances keep it.** Buy-order range reach sets `passThroughZarzakh`: it measures how far apart two systems are, not a way to fly. That CCP counts order range through Zarzakh is assumed, not verified. Kills-near-my-route sets it only when the route itself includes Zarzakh, so the neighbours of that stop still count.
- **Not modelled:** the six-hour timer, which gate the pilot entered by, and a stop in Zarzakh mid-trip (each leg is searched on its own, so the next leg leaves by any gate).
