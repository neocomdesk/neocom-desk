# Scope decisions — Feeder accrual: settled-otherwise needs a dated mode history, credit rounds toward zero (issue #4510)

_Recorded 2026-10-20 · issue #4510._

- **Settled otherwise is read from a dated mode history (`{from, mode}` changes), not the feeder record's current `mode`.** Switching it off resumes accrual from the switch day itself (inclusive), never backfilled, which needs the dates. The record stores only `mode`, so the writer ticket persists the history; this ticket defines the engine input and the payout shape only.
- **The display rounds the balance down to whole ISK in magnitude, credit included.** A credit is never overstated; nothing is rounded per day.
- **Payouts count the moment they are recorded; a journal match only attaches to one. "Not a payout" payouts are excluded.**
