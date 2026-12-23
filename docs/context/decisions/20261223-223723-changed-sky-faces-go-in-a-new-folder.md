# Scope decisions — Changed sky faces go in a new folder, because the app keeps them for good

_Recorded 2026-12-23._

- **<Decision>.** <Why, and what it rules out.>

- **The faces in `public/hologram/` live in a versioned folder (`v2/`), and a change to any of them moves all of
  them to the next one.** The service worker serves `hologram/` cache-first by URL, so a file replaced under
  its old name never reaches anyone who has already opened the ring. The lossless faces of 2026-12-23 kept
  their names and so did not reach them.
