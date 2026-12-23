# Scope decisions — Assets browsing and totals cover every picked Character

_Recorded 2026-12-23._

- **The Character filter scopes the whole Items tab, not just search.** With All characters picked, the location list, drill-down, All items, totals, bulk actions and export hold every Character's assets, as Ships and Move already did. Merging only while searching (#85) presented one pilot's total under an "All characters" picker. Rules out a separate "include alts" switch.
- **No total is shown until every picked Character has loaded.** The active Character's rows appear at once; counts and ISK wait behind one spinner line, and a link into an alt's place waits too instead of reading "gone". A Refresh keeps the old figures on screen while it reloads.
- **A Character that can't be read is left out and named on the picker's dot;** the rest still total.
- **A badge names the holder only when it is not the active Character.** A place row names a lone other holder, or gives the number of Characters with their names in the tooltip. This is the search rows' existing rule.
- **An item two reads both hold counts once.** An item just moved between Characters can sit in both caches; the active Character's copy wins.
- **The Cost column stays hidden while the list spans Characters,** now also when browsing, as the Stock Cost Basis decision (#6381) requires: one pilot's buy history must not price another's units. It returns under This character.
