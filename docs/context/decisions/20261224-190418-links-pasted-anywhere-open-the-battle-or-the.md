# Scope decisions — Links pasted anywhere open the battle or the fitting

_Recorded 2026-12-24._

- **A zKillboard kill or related-kills link pasted anywhere opens its fight in Travel › Battles**, not the killmail and not Fittings. It opens the same way as the link box on that tab, and replaces the landing entry, so one Back undoes the paste. A Neocom Desk killmail link is left alone: it already opens in the browser.
- **A fitting link pasted anywhere opens in Fittings**: EVEShip.fit, EVE Workbench, a Neocom Desk fitting address or permanent share link (not the short `/s/` link), and ship DNA. An EVEShip.fit killmail link counts as a fitting.
- **EVEShip.fit links are read by the dogma engine that site publishes** (`load_esf_link`, `load_link`), written out as EFT, and passed to the EFT loader, so a new engine pin brings new link kinds. All kinds the site has written are read: `esf1`, `v1` to `v3`, `eft`, `killmail`.
- **Other fitting sites are not read.** None documents a public way to fetch a fit from its address; their EFT export pastes as before.
- **Only a paste that is nothing but the link counts**, so a chat line that mentions one is left alone.
- **A pasted fitting link that fails opens the Import dialog with the reason, and one that finishes after the pilot moved on is dropped.** Links wait on other sites, so neither can be silent.
