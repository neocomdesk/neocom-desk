# Scope decisions — Discord market commands are public and read only published snapshots (issue #8047)

_Recorded 2027-01-01 · issue #8047._

- **`/price` and `/contracts` answer anyone in a server that has the bot.** No Discord Link, corporation connection or account, and replies are shown only to the caller. This widens the first version's scope, which served one corporation's members.
- **They read only published public data:** **Open Price**, the **Public Contract Offers snapshot** and the app's static item list (`/contracts` adds ESI names for items not on the market). No new crawl and no ESI market read per request, so a price is a day old and says its date.
- **Only NPC stations are named.** An offer in a player structure shows the region alone.
- **A contract's price is quoted only when it sells the one item for ISK,** cheapest per unit. Bundles, trades and auctions without a buyout are counted but not priced.
- **Item autocomplete cannot be deferred.** The name list is held in memory, and a cold instance may offer no choices for a keystroke: the proxy Worker answers a slow one with an empty list.
- **`/hauls` is deferred:** hauling ranking lives in the client.
