# Scope decisions — Invention Plan: what a picked blueprint original changes and how break-even is measured

_Recorded 2026-12-19._

- **<Decision>.** <Why, and what it rules out.>

- A picked original is stored as the T1 blueprint's `materialSourcing` entry (`original: true` plus its price), not a new plan field.
- Its price is never part of cost per copy or the amount still to buy: it is a one-off purchase.
- "Beats copies after" is price divided by (cheapest single-item copy price per run in the hub's region, minus the copy job fee).
- "Pays for itself after" is price divided by the fed Build Plan's profit per run with its blueprint cost taken out and the expected invention cost per run taken off. With no fed plan it is not shown.
- With "Use copies I have" off, the cheapest copy price per run is now part of each attempt's cost.
- A market sell order lasting 365 days is shown as an NPC vendor.
