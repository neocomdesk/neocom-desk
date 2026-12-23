# Moon mining at scale

Partly built. Still only here: adjusting the tax of a whole pop (a rate or no tax), for everyone except chosen Miners, or for one Miner by character (steps 4 to 4c). Also unbuilt: picking a payment to see the pops it cleared (1c), the Miner × pop side panel (2) and Reverse on a scheduled rate change (3b).

Source: `src/mockups/MoonMiningAtScale.stories.tsx` (data in `moonScaleFixtures.ts`). Story ids are `mockups-moon-mining-at-scale--<step>`. Sample data; the ticket text wins over the picture.

One officer's view of a corp whose heaviest miner (Varro Kestane, two characters) mined on 68 of 79 days, with both characters, across 20 moons and 57 pops (215 lines). Today is 18 Oct 2026 14:00 EVE; the Aug bill went out 1 Sep, the Sep bill 1 Oct (due 15 Oct). The calendar bill drawn here was replaced by Late notices and each Miner's Running account (decision 20261120-235011). The Miner and Miner × pop pages are sums of the same generated lines, and the Pop page's focus pop ties to them. The Pop page's other Miners and other pops, and the Miners list (13 of 61 shown), are synthesized or asserted totals. The separate Corp Tax Book mockup's bills page uses its own sample data, so its totals do not tie to these pages (a build must read both from one read model).

**The pop is the unit.** Each page names the next one as a link instead of repeating it: Miners → Miner → Miner × pop, and Pop → Miner. Miner × pop is a side panel (`SlideOver`, a sheet on a phone) opened from a row on either page, not a page: it is four day lines and two payments. Built from shipped parts: Panel, DataTable (month `groupBy`, dense phone cards), StatChips, `FilterBar` (the funnel), `TableActionsMenu` (the export menu), `SlideOver`, `Fields`, Modal. One proposed primitive: a percent field, where the % sits inside the input so nobody types it. The export file name needs a moon-tax surface in `downloadCsv` (the mockup borrows an existing one).

Reviewed by a CEO persona, a UI/UX reviewer and a junior accountant (findings folded in below). "Credit held" in the adjust and dismiss dialogs is a proposal (an overpayment becomes credit on the next bill); it is not decided. Open items for the build tickets: add "Pop" to the glossary or say Extraction (the glossary has no Pop), ageing buckets, a payment reference and unapplied-balance line, a bill number linked from payments, and one read model so bills and Miners totals tie.

Phone shots not named `-phone` are the same story rendered at 390: `npm run ui:shot -- mockups-moon-mining-at-scale--<id> --widths 390`.

| Step |
|---|
| 1 · Miner: chips, pops folded by month (bill and owed in each header), footing line, Payments, Activity |
| 1b · Miner, Owed filter |
| 1c · A payment selected: the table shows only the pops it cleared |
| 2 · Miner × pop, as a side panel: days, price source, payments that cleared it |
| 3 · Pop: moon totals, who mined it, the moon's pops, footing, Activity |
| 3b · Pop with a scheduled rate change and Reverse |
| 4 · Adjust a pop (rate or no tax); effect shows tax, owed and credit held |
| 4b · …for everyone except chosen Miners |
| 4c · …for one Miner, by character, from the Miner × pop page |
| 5 · Dismiss a whole pop's tax |
| 6 · Change a moon's rate from a date |
| 6b · …for all 20 moons |
| 6c · A start date in the past is refused (taxes cannot be backdated) |
| 7 · Miners: who gets the next bill |
| 7b · Ticked rows: count-labelled Send bills button |
| 7c · Overdue filter: Send reminders |
