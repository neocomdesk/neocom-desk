# Scope decisions — Market labels name one thing each: Order Book, Corp Transactions (issue #1424)

_Recorded 2026-09-24 · issue #1424._

- **Market's item sub-tabs read "Order Book" and "Price History"; Wallet's corp-only tab reads "Corp Transactions".** Fixes label collisions across nesting levels (Market containing "Market Data", "History" meaning two different things, "Orders" meaning open orders on one tab and ended orders on another). No id, param, or path changed — only display strings. History lists Transactions only (`20261013-090305`). The item chart tab keeps "Price History" — it is the GLOSSARY.md glossary term and "Price" already distinguishes it from the top History tab.
