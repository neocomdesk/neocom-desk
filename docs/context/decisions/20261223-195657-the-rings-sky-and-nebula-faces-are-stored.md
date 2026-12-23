# Scope decisions — The ring's sky and nebula faces are stored lossless, smoothed and dithered

_Recorded 2026-12-23._

- **The faces in `public/hologram/` (`nebula-*`, `sky-*`) are lossless WebP, not lossy.** The nebula, Jove and the other dark skies drew dark, blocky rectangles behind the ship. The faces hold values of about 3 to 20 per channel, and lossy WebP codes them in 4:2:0 chroma and 16-pixel blocks, so a one-step colour change between blocks showed. A lossless face has neither.
- **The dark parts of each face were smoothed and dithered once, here.** A Gaussian blur (7 pixels) weighted by darkness, then plus or minus 0.75 of a level of noise, so the faces' own 8-bit steps are not contours either. The bright cloud and star areas are untouched. The six faces of one sky are processed alone, so a seam can differ by a level or two in the darkest corners, which is invisible.
- **The hologram package's `convert.py` stores the same faces lossless,** so the next rebuild from CCP's client files does not bring the blocks back. Until that rebuild is published, these files are the ones that fix it; the pipeline's lossy output must not overwrite them.
- **The files grew from 264 KB to 3.8 MB in all.** They are fetched only when a background is first asked for.
