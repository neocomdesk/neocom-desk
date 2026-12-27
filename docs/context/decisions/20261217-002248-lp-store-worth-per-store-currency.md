# Scope decisions — LP Store: worth per store currency (issue #7547)

_Recorded 2026-12-17 · issue #7547._

- **Worth per item = (net revenue − ISK cost − build cost − priced required items) ÷ the currency quantity.** The currency is never counted free: when nothing prices the product the worth stays empty ("—"), like an unpriced ISK/LP.
- **An offer with LP and a currency item gets no worth per item.** Splitting its value between LP and the item needs an LP Value and an item value at once; no event store mixes them, so it waits for one that does.
