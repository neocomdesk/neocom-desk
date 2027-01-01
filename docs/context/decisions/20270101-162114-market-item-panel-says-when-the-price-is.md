# Scope decisions — Market item panel says when the price is low, usual or high (issue #8041)

_Recorded 2027-01-01 · issue #8041._

- **The Market Browser item panel states the price against its 90-day median in all three cases, a dip included.** "Is this a good moment" is answered by "usual" and "low" as much as by "high". Same engine, windows and ±20% thresholds; no second measure.
- **Facts, not advice.** A low price is never called a deal, and there is no buy or sell verdict and no market-wide scanning.
- **The facts are chips in the order book's summary row, beside Spread, and the row's Best sell and Best buy chips are gone** (the Sell and Buy table headers already carry those prices).
- **Under 30 traded days of 90, "Traded" replaces the other facts.**
- **Price war is 3 or more of the 5 cheapest sell orders issued or re-priced within 6 hours**, sell side only. A day would flag nearly every busy hub item.
