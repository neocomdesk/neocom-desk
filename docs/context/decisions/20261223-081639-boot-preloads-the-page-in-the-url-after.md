# Scope decisions — boot preloads the page in the URL after the frame paints

_Recorded 2026-12-23._

- **`bootShellPreload` preloads the page the URL names, not always Overview.**
  This narrows
  [the signed-in shell preload](20260928-165726-signed-in-shell-is-lazy-preloaded-at-boot.md),
  which started `Layout` and `Overview` on every path. A deep link used to
  download Overview for nothing and ask for its own chunk only after the
  Character read. `/`, `/callback` and unknown paths still get Overview.

- **Overview loads beside `Layout`; any other page waits for the frame to
  paint.** Starting a large page beside `Layout` was measured and rejected:
  linking the ship page's modules delayed first paint on a warm fitting editor
  load from about 0.6 s to 1.1 s (4x CPU slowdown).

- **The fitting editor also starts its data and ship engine files then.**
  `warmFittingEditor.ts` imports only loaders already in the boot graph and
  the small engine loader, so it does not wait for the editor's own code. A
  file missing from its list still loads, only later.

- **The ship data percentage is measured against file sizes fixed at build
  time.** The server compresses the files, so `Content-Length` is smaller than
  the bytes the page reads and the figure could pass 100%.

- **`routeChunks.ts` matches paths itself and repeats the editor's path.**
  `bootImportGraph.test.ts` keeps react-router and feature code out of the
  boot preload. A test holds the path equal to `FITTING_EDIT_PATH`.
