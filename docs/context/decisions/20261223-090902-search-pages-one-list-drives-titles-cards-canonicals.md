# Scope decisions — Search pages: one list drives titles, cards, canonicals and the sitemap

_Recorded 2026-12-23._

- **`workers/link-preview/searchPages.mjs` lists the pages that open without a login and are worth finding in a search engine.** The Worker serves each one its own title, description, 1200x630 card and canonical address; the build writes `sitemap.xml` from the same list. A test fails if a listed page needs a login, is not a real tab, or has no card image.
- **The canonical address drops the query string.** A shared link with an item, pilot or route in it is the same page to a search engine. Rules out indexing one page per item for now. A preview bot that gets a live card (an item, a pilot) gets no canonical, or Facebook would swap it for the plain page card.
- **The app keeps the served title only for a Visitor reading English on the page they landed on.** Google reads the title after the scripts run, so the tab title would otherwise replace the search title. A signed-in pilot and every other language keep the normal tab title.
- **Pages other than the home page have no per-language address.** They translate in place for a person; search engines list the English version.
- **`/travel/map` is the star map's search page.** `/share/map` only redirects there, so it carries that page's canonical address and is not in the sitemap.
