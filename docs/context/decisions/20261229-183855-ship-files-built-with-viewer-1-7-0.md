# Scope decisions — Ship files built with viewer 1.7.0 are hosted under v7

_Recorded 2026-12-29._

- **Ship data built with viewer 1.7.0 is hosted under `hologram-skins/v7/`; `v6/` stays as it is.** Production reads
  an older prefix, so the rebuild goes to a new one. `v7/` must be uploaded before this reaches `dev`.
- **The logo switch is remembered per hull, as the background choice is,** and draws the active Character's
  alliance and corporation logos.
- **Warp and siege are exclusive on the ring.** A fit entering siege turns the warp button off; pressing warp
  leaves siege, and releasing it returns the ship to the fit's siege.
