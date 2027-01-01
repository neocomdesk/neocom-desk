# Command palette ("Go to")

Global modal launcher: one search box over grouped results to jump to a page or tab, run a command, switch Character, find an owned asset, open an item or an LP Store, or open a contact. Not a page; no route. Mounted once in `Layout` for every route (the modal), and its body also renders in place as `InlineCommandSearch` (the /login hero today, the phone More sheet next). User goal: get anywhere in the app from the keyboard (or one tap) without learning the nav. It is explicitly not a page filter: a page's own search box filters that page, the palette goes elsewhere (the empty state says what it searches).

Code: `src/features/commandPalette/` (`CommandPaletteHost.tsx`, `CommandPalette.tsx`, `store.ts`, `types.ts`, `usePaletteSearch.ts`, `providers.ts`, `assetsProvider.ts`, `marketItems.ts`, `lpStoresProvider.ts`, `contactsProvider.ts`), nav descriptor `src/app/navDestinations.ts`, chord helpers `src/lib/shortcuts.ts`, ranking `src/lib/rankedSearch.ts`, openers `src/app/RailNav.tsx:47`, `src/app/MobileMoreSheet.tsx:106`.

## Summary

| Feature | What | Where |
| --- | --- | --- |
| Open: chord | Ctrl+K (Windows/Linux) / Cmd+K (Apple), also from inside text fields; again to close | `CommandPaletteHost.tsx`, `shortcuts.ts` `isCommandPaletteShortcut` |
| Open: desktop button | "Go to..." button top of the rail, shows the chord | `RailNav.tsx:47` |
| Open: phone | Search field at top of the More sheet (closes sheet first) | `MobileMoreSheet.tsx:106,153` |
| Groups | Pages, Commands, Characters, Fleet ops, Items & ships, Places, LP Stores, Contacts, Pilots, corporations & alliances; ranked by match quality | `CommandPalette.tsx` `useShippedProviders`, `rowBudget.ts` |
| Row actions | One row per thing; its other destinations are options under the highlighted row | `entityActions.ts`, `itemsProvider.ts` |
| Keyboard | ArrowUp/Down, Home, End, Enter, Escape; focus stays in input | `CommandPalette.tsx` `handleKeyDown` |
| Pointer | Click a row to activate; mouse-down does not steal focus | same |
| Locked pages | Marked with amber dot + sr-only text, still navigate | `result.locked` |
| Loading / error per group | "Searching..." row; "Couldn't load these results" in that group only | `usePaletteSearch.ts` |
| Result count (a11y) | polite live region | `CommandPalette.tsx` |

## Purpose and user goal

"Take me to X." One box to go anywhere without learning the nav: a page or tab, another Character, an owned asset, an item, an LP Store or a contact (#2318).

- **Top jobs (ranked):** 1. "Go to that page or tab by name." 2. "Switch to that Character." 3. "Where is this item, across my Characters?" (assets, market items).
- **Device and cadence:** desktop primary (owner, 2026-10-11), by keyboard chord, many times a session (inferred). Phone parity: the More sheet's search field opens it (`20261002-145653-go-to-button-opens-the-command-palette`); phone use is one-off lookups (owner, 2026-10-11), so the palette matters little there.
- **Above the fold:** n/a. Moment of use: mid-session, opened by Ctrl/Cmd K or Go to; the search field and the first group of results.
- **Not for:** filtering the page underneath (its own search box does that).
- **Sources:** owner, 2026-10-11 (desktop primary, phone for one-off lookups); #2318; decision `20261002-145653-go-to-button-opens-the-command-palette`.
- **Unconfirmed:** usage cadence.

### Mobbin brief

- **Fit:** high. Command palettes and quick switchers are a standard pattern.
- **Analog apps:** Linear, Raycast, Slack (quick switcher), Notion.
- **Screen queries:**
  - `web: command palette modal with one search field and results grouped under headings for pages, commands and people`
  - `ios: full-screen search with results grouped by type`
- **Flow queries:** none.
- **Mobbin won't help with:** nothing notable.

## Opening and closing

- Chord: `isModChord(event, apple, 'k')` - exactly one modifier per platform (Cmd on Apple, Ctrl elsewhere), Alt and Shift disqualify (`shortcuts.ts`). `preventDefault` stops the browser's own Ctrl+K. Listener is always attached (not part of the single-key shortcut table, so unaffected by WCAG 2.1.4 considerations) and fires from inside inputs.
- Toggle: pressing again closes. It will not open on top of another open `<dialog>` (`document.querySelector('dialog[open]')`) so two modals never stack; if the palette itself is open it closes.
- Rendered only while open (`open && <CommandPalette>`): every opening starts with an empty query and the first result highlighted; live reads cost nothing when closed. Signing out hides it so the next shell is not pre-opened.
- Escape closes (handled in the input's key handler because a search input would otherwise spend Escape clearing text). Activating a result closes first, then runs, so the dialog hands focus back before the navigation's own focus lands.
- Shortcut listed in Help > Shortcuts (`ShortcutsPanel.tsx`, row "Open the command palette"). It also has a rail button and the More sheet's search field (`20261002-145653-go-to-button-opens-the-command-palette`), since a hidden chord is undiscoverable and phones have no keyboard.

## Search model

- `usePaletteSearch(providers, query)`: trims the query, sorts providers by `order`, skips those whose `minQueryLength` exceeds the trimmed length, asks each provider during render (memoised on providers + query). Sync answer renders immediately; Promise answer shows that group as `loading` until it settles; rejection shows an error row in that group only; stale answers for an old query are dropped and their `AbortSignal` aborted. Empty groups are hidden. Only the network lookup (pilots, corporations, alliances) is debounced.
- **Places** (#5742, `placesProvider.ts`): solar systems (SDE), NPC stations, structures Dexie already knows (`searchKnownPlaces`) and Place Nicknames; local reads only. An exact system leads, then matching nicknames, then other systems and stations (trade-hub stations first). Enter opens Route Safety there; the row's waypoint action (Shift+Enter) sets the in-game waypoint and keeps the palette open to show the outcome.
- Highlight is tracked by `groupId:resultId`, so a late group cannot move a row the pilot arrowed to; a new query resets it. With no arrow press it is the top row, and only once no non-late group is loading. Home/End/arrows wrap via `moveHighlight`.
- Ranking (`rankedSearch.ts`): case-insensitive; exact name > prefix > substring > secondary-field-only match; alphabetical within rank; empty query returns nothing. Per group cap `GROUP_LIMIT = 6` rows.
- ARIA: hand-built combobox (input `role=combobox`, `aria-activedescendant`), one `role=group` per provider labelled by heading, results `role=option`. "Nothing matches." when query non-empty and no group has rows.

## Groups

| Order | Group | Min chars | Matches | Enter | Source |
| --- | --- | --- | --- | --- | --- |
| 0 | Pages | 0 (an empty query lists none) | label, breadcrumb, keywords | `navigate(path)` | `listNavDestinations` |
| 1 | Commands | 1 | label | run command | `PALETTE_COMMANDS` |
| 2 | Characters | 1 | Character name | switch Character | Dexie `characters` |
| 2.5 | Fleet ops | 1 | op name | open the op | fleet store |
| 3 | Items & ships | 2 (market-only items: 3) | `itemSearch.ts`: exact, prefix, substring, word prefixes ("dam con", "navy raven"); ships and owned things first, blueprints and SKINs last | see "Row actions" | SDE market catalogue, Ship Tree, blueprints, cached assets and corp assets |
| 4 | Places | 2 | systems, stations (4+ characters; "Jita 4-4" reads as planet 4, moon 4), structures, Place Nicknames | Route Safety; Shift+Enter sets the waypoint | local reads |
| 5 | LP Stores | 2 | NPC corp name | open the store (`/wallet/lp-store/<id>`) | SDE and cached balances |
| 6 | Contacts | 1 | contact name | Show info; a pilot also offers Pilot Lookup | cached contacts |
| 9 | Pilots, corporations & alliances | 3 | a full name (everyone) or part of one (needs the search permission) | pilot: Pilot Lookup; corporation or alliance: Show info | `POST /universe/ids`, character search |

## Row actions

A ship or item has Show info, and also Market (if it is on the market), Fit (a hull: the Ship Info window's Fitting tab), Assets (if any Character owns it), Corp assets (the active Character's corp has it and they can read it) and Build (it has a blueprint; "New" or "Open" Build Plan). A pilot has Pilot Lookup and Show info.

Enter runs the first that applies: the setting (Settings › Display, one for ships, one for items), then the page (`pageActionFor`: Assets, Corp assets, Market, Build Plans, Ships), then Fit for a ship and Show info for an item.

The highlighted row lists its actions under it. Right (with the caret at the end) and Left move between them; another row has a ⋮ that highlights it. While a group that could outrank the top row is loading nothing is highlighted, and Enter is held until it answers.

## Persistence and permissions

Query and highlight are component state; no recents, no history. The two Enter settings are synced settings (`actionSettings.ts`). Open state is a zustand store (`store.ts`). ESI: only the pilots, corporations and alliances group, which sends the typed text to `POST /universe/ids` (and the character search when the active Character may use it) after a 300 ms pause for any query of 3 to 50 name characters, including a Visitor's; its failure shows the group's own error row. Every other group reads Dexie caches and the SDE snapshot. Scope handling: assets and contacts need their scope on the Character's token, corp assets need the role that reads them; pages are marked locked via `useLockedRoutes(NAV_LOCK_PATHS)`.

## Test-covered behaviours

`CommandPalette.test.tsx` (opening, keyboard, row actions, held Enter, group failures), `entityActions.test.ts`, `itemSearch.test.ts`, `itemsProvider.test.ts`, `entitiesProvider.test.ts`, `placesProvider.test.ts`, `rowBudget.test.ts`, `usePaletteSearch.test.tsx` and the other provider tests.

## Interview Q&A

1. **Why is the palette rendered only while open?** So every open starts clean and the live Dexie queries (characters, contacts, assets) and corp-access reads cost nothing otherwise (`CommandPaletteHost.tsx` comment).
2. **How does Enter pick a result?** The highlighted row's first action: the pilot's setting, else the page they are on, else Fit for a ship and Show info for anything else (`entityActions.ts`).
3. **What does an empty query show?** A hint, and on desktop the recent views; no groups.
4. **Why do thresholds differ per group?** Market-only items would match half the catalogue under 3 characters; owned things, ships and LP Stores start at 2; people and commands at 1.
5. **How does it avoid costing ESI calls?** Assets/contacts/LP balances are read from Dexie only; names from cache; no ESI request on typing or open (`assetsProvider.ts`, `contactsProvider.ts` file comments).
6. **What does a locked page do?** Still navigates so `ScopeGate` can explain; the row gets an amber dot and sr-only "locked" text (`result.locked`, `navDestinations.ts` `listNavDestinations`).
7. **Why does it refuse to open over a dialog?** Two stacked modals would leave Escape closing the palette back onto a forgotten dialog (`CommandPaletteHost.tsx`).
8. **Why was the on-screen opener added after the shortcut-only decision?** Discoverability and phones without keyboards; it says "Go to" with a caret, not "Search" with a magnifier, to avoid reading as a page filter (decision `20261002-145653`).
9. **What happens when a provider rejects?** Only its group shows `groupError`; others render; the status region appends the error (`usePaletteSearch.ts`, `CommandPalette.tsx`).
10. **How are items ranked?** An exact name first; then ships and owned things, other items, blueprints, SKINs; within each, prefix, substring, then word prefixes (`itemSearch.ts`).
11. **What does the Assets action open?** `/assets?q=<name>&chars=all`, so the page searches every Character (`assetsSearchHref`).

## Observed gaps

- No recent items. Settings sections and Help tabs are listed as tabs (`SETTINGS_TABS`, Help tabs; Settings sections hidden-from-tab-bar only at `md+`, still palette-listed), but individual settings (e.g. Week starts on) are not searchable.
- No palette entry for the Contacts All-characters view (controlTabs) or for Alerts filters/mute.
- Characters, commands and contacts groups need >= 1 char; group results capped at 6 with no "show more".
- Assets/contacts groups are only as fresh as the caches; a never-opened alt contributes nothing, with no hint that it is missing.
- No command for refresh, theme, log out or export. **Send feedback** opens the dialog ([help-faq](help-faq.md)).
- Contact and asset sublabels are built with `toLocaleString` and English-only i18n strings.
- No on-screen opener on phone outside the More sheet (decision accepted).

## Improvement ideas

- Recently used destinations on an empty query; pin favourites.
- Prefix operators (`>` commands only, `@` characters) and per-group "see all N".
- Surface stale-cache warnings per group; allow "include uncached characters" action.
- More commands: switch time zone, toggle compact mode, refresh page, log out.

## Inline use and the empty state

- `InlineCommandSearch` (`InlineCommandSearch.tsx`) is the same body without the modal: the caller owns the query, the results open under the box, Tab leaves it, Escape clears it, and there is no Recent list, empty-state hint or key hint. It shows a static box until the first focus or keystroke, then swaps in the lazy body and retakes focus; one `inputRef` serves both. `captureShortcut` makes Ctrl/Cmd+K focus it where no modal host is mounted.
- With no results, a Visitor (no stored Character) sees `PaletteLoginPrompt`: "No results found. Log in with EVE Online to also search partial pilot names, your assets and your contacts." and the EVE login button. Anyone else sees "Nothing matches." (decision `20261218-114731`).

## What viewers ask

### How do I find anything fast?

Press Ctrl K, or Command K on a Mac, and type a page, item, pilot or place. You can also just paste: a fit opens in Fittings, an item list in Appraisal, a skill plan in Skills, and a D-Scan or Local list in Pilot Lookup.

- Why: EVE lets you copy almost everything, so pasting is the quickest way in.
- Page: `/help/shortcuts`
- Login: not needed
- Also asked as: search, find a page, shortcut, ctrl k, paste, where is
- Answer id: `goto-paste`

### How do I jump straight to a ship's market or my assets from search?

Search the ship or item once. The highlighted result lists its choices underneath, such as **Fit**, **Show info**, **Market** and **Assets**. Press the right arrow to move to one, or tap it. On another result, the three dots show its choices.

- Why: one result per thing is quicker than hunting through several lists for the same name.
- Page: `/help/shortcuts`
- Login: not needed
- Also asked as: search actions, open market from search, find item, fit from search
- Answer id: `goto-actions`

### Can I change what Enter opens in search?

Yes. In Settings, under Display, the **Search** panel has one choice for ships and one for items. **Automatic** follows the page you're on, so on your assets page Enter opens assets.

- Why: a trader, a builder and a fitter each want a different place first.
- Page: `/settings/display`
- Login: needed
- Also asked as: default search action, enter opens market, search settings
- Answer id: `goto-enter`
