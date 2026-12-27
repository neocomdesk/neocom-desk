# Scope decisions — Corp Tax Book: an officer write-off applies after payments (issue #4637)

_Recorded 2026-10-21 · issue #4637._

- **A write-off forgives the Miner's oldest unpaid days**, also when it names a Late notice (`20261120-235011`).
- **Write-offs apply after every payment, in the order they were recorded.** A payment always stays on the days it paid, and a verify link or `meta/paid` never loses one to a later write-off. What a write-off finds nothing left to forgive is dropped, never credit.
- **A day a write-off forgives in full is settled**, and the sync records it paid like any other, so it closes for good (D22).
- **The miner's line keeps the before and after.** It shows "Corrected by the corporation" (`CorpCorrectedAmount`), as an Adjustment does. A day forgiven in full reads **Waived**; the officer's day list says Written off.
- **The leaver write-off writes off the whole balance.** Write-off docs from before this change carry no `uids`: the book applies them, but the miner can't read them.
