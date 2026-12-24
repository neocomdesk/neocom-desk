# Scope decisions — Sky faces are levelled where they meet

_Recorded 2026-12-24._

- **The faces in `public/hologram/v3/` are the pipeline's, with each step between two faces shared out over an
  eighth of a face.** Unlevelled, the dark parts of every sky showed the straight edges of a box around the
  ship, worst from below.
- **They were levelled from the 384px files** with the package's `levelSeams`; the next pipeline build does the
  same at full size.
