# Scope decisions — Language home pages: one address per language for search engines

_Recorded 2026-12-23._

- **Each non-English language has its own home page at `/de/`, `/fr/`, `/ru/`, `/ja/`, `/ko/`, `/es/` and `/zh/`.** The build writes a static page per language with its own title, description, hero and canonical address, so a search engine can list it. English stays at `/`.
- **The language links live in the sitemap (`hreflang`), not in `index.html`.** `index.html` is served for every route, so tags there would claim every page is a language home.
- **Opening a language home saves that language, unless a pilot is signed in.** The rest of the app has one address per page and reads the saved choice. A signed-in pilot keeps the language they chose.
- **Other pages get no language address.** They show little until the reader types something, and they already translate in place. Shawn, 2026-12-23.
- **The hero snapshot is kept per language** (`landingShell.<code>.snapshot.html`). A hero change regenerates all eight with `-u`.
- **The link preview picture stays English** on every language home.
