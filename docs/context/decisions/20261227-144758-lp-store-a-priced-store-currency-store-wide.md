# Scope decisions — LP Store: a priced store currency, store-wide owned stock and the compared rate

_Recorded 2026-12-27._

- **A store currency is the one item an offer costing no LP charges, on at least two such offers: its sole required item, else its sole unpriced one.** A priced component (event stores' True Cryonic Component trades at a price) is still what the store charges. An offer asking for two priced items names no currency. Nothing is hard-coded.
- **Worth per item is shown beside what selling the item pays.** A currency with a price is compared with that price; offers that exchange one priced currency for another get a worth like any other.
- **One "Worth" column, offers grouped by currency, the largest group first.** Each figure is compared only within its currency, and the group header says what one sells for. A store with no LP offers drops the ISK/LP column and the LP balance.
- **ISK/LP is compared with the pilot's LP Value, else the store's market rate.** With neither, no comparison is drawn. A negative rate reads "Loses ISK" rather than a percentage.
- **"Use my materials" / "Use my assets" is one store-wide toggle, not one per offer.** It nets owned build materials and required items (never the currency itself) out of every offer, so the whole table re-ranks on the same basis. It counts every Character's stock, as the table always has; the spend plan stays on the active Character.
- **A currency store's spend plan spends the active Character's holding of each currency and sells what is left.** The floor per item is what selling it now pays after sales tax, so no redemption is picked that pays less than selling the currency.
