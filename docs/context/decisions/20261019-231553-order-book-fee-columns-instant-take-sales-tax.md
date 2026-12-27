# Scope decisions — Order book fee columns: instant take, sales tax on buy orders only

_Recorded 2026-10-19._

- The Market Browser order book's opt-in **Tax & fees** and **Final price**
  columns (per unit, off by default, so they show in the expanded row's hidden
  columns until ticked) price what you would clear at a row's price: a buy order is priced as selling into it, a sell order as listing your own beside it.
- On a **buy order** you are selling into it: Accounting-reduced sales tax is
  charged and Final price is what reaches the wallet. For the sell side see `20261019-235231`.
- Like the Appraisal net chips, the columns exist only once the active
  Character's Accounting and Broker Relations levels have loaded; never off an untrained placeholder.
