# Link preview Worker

Gives every app link its own preview card (`og:` tags) and an HTTP 200; the
static host answers deep paths with its 404 page.

- Every known page gets its own title and line (`pages.mjs`). The home page is untouched.
- Pages that open without a login get their search title, description, card image and
  canonical address from `searchPages.mjs`. The build writes `sitemap.xml` from the same
  list. After changing a headline or description there, run `npm run social-card`.
- Preview bots also get live data for links that name their subject (`cards.mjs`):
  fleet ops open to the link, shares, fits, killmails, pilots, market items,
  appraisals, routes, battles, the map, corporations. Cards use only publicly readable data.
- Any failure falls back to the page card, then to the origin response.

The deployed Worker keeps its first name, `neocom-desk-fitting-preview`, so its
routes carry over. Deploy by hand, from a checkout with `npm ci`. Card images are served from production, so
after adding one, deploy only once it has been promoted to `main`:

```
cd workers/link-preview
npx wrangler@4 deploy
```

Check a link with `curl -A Discordbot -i '<link>'`. Discord caches a card per
message, so test with a new link.
