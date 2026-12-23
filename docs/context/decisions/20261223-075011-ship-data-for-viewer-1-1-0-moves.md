# Scope decisions — Ship data for viewer 1.1.0 moves to v5 (issue #7786)

_Recorded 2026-12-23 · issue #7786._

- **Ship data built with viewer 1.1.0 is hosted under `hologram-skins/v5/`; `v4/` stays as it is.** Production reads `v4/` with viewer 0.1.31, which ignores the new solid layers and the turn-to-the-eye billboards, so it would draw the Triglavian core without its black ball and with a tilted ring.
- **`v4/` is frozen until no production release reads it.** The first `develop` to `main` promotion that carries this change moves production to `v5/`.
