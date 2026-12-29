# Scope decisions — Rebuilt ship files with the missing effects move to v6

_Recorded 2026-12-28._

- **Ship data built with viewer 1.5.0 is hosted under `hologram-skins/v6/`; `v5/` stays as it is.** The format is
  unchanged, but production reads `v5/`, so the rebuild goes to a new prefix until a release moves it to `v6/`.
