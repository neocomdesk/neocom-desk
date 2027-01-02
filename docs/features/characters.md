# Characters

Route `/characters` (`src/routes/Characters.tsx`). The roster of every Character logged in on this device: stats, filtering, grouping, starring, add, remove. Picking one makes it active and navigates away. UNGATED (`src/app/routeScopes.ts:51`), cache-first from Dexie. Also the landing after adding an alt (`Callback.tsx`) and the fallback when Characters exist but none is active (`Root`). Shared pieces `CharacterHeader` and `CharacterFilterControl` are described at the end.

| Feature | Where |
| --- | --- |
| Card (default) / Table view toggle | `Characters.tsx:1751`, `useCharacterViewMode` (`charactersViewMode`) |
| Search (name or corp) | `FILTER_PARAMS.q` |
| Filters: queue state, corporation, group, starred only, has alerts | `Characters.tsx:1585-1671` |
| Sort: name, SP, wallet, group, alerts + direction | `SORT_KEYS`, `groups.ts sortCharacterIds` |
| Starred-first layer (also orders the shell character switcher) | `starredCharacters.ts` |
| SP Farm mark (table column + row menu; scopes SP-ready and its alert) | `spExtractionSettings.ts` (`sync.spFarmCharacters`) |
| Groups (create, rename, reorder, delete, assign), headed "Name · 3" | `GroupSectionHeader`, `overviewGroups.ts`, `groups.ts` |
| Columns picker (table) | `ColumnPickerMenu`, `characterColumns.ts` |
| Export CSV / XLSX / copy | `charactersCsv.ts`, `TableActionsMenu` |
| Row menu (context menu / more actions) | `CharacterRowContextMenu.tsx` |
| Refresh all (live) | `handleRefreshAll` `:1192` |
| Add character (plain / custom permissions) | split button `:1501`, `loginFlow.ts` |
| Remove character | modal `:1819`, `removeCharacter.ts` |
| Density select | shared `useFontScale` |

## Purpose and user goal

See which alts need attention (queue idle/ending, PI stopped, free job slots, alerts) and jump to one; manage the roster. Decisions: `20260907-092320-starred-characters-on-the-characters-page.md`, `20260909-130638-characters-table-view-mobile-scroll-roster-overview-split.md`, `20261229-110225-a-phone-never-gets-a-label-per-cell.md`, `20260925-230353-character-cards-gain-a-non-zero-attention-chip.md`, `20260927-071415-characters-table-gets-a-group-column-and-remove.md`, `20261005-202754-characters-table-remove-folds-into-the-row-menu.md`, `20260926-220722-character-removal-leaves-remote-data-to-the-inactivity.md`, `20260829-094708-multi-character-from-day-one.md`.

- **Top jobs (ranked):** 1. "Which alt needs attention?" (queue idle or ending, PI stopped, free job slots, alerts). The attention scan in the table is the main reason to open the page: someone with 20 Characters scrolls the list and sees what is going on with each (owner, 2026-10-11). 2. "Switch to that Character and land back where I was" (#1764). 3. "Manage the roster": add, group, star, remove.
- **Device and cadence:** desktop primary (owner, 2026-10-11). Phone parity: #1764 names "every multi-boxer on a phone" and made Characters a tab-bar choice; the table view on a phone is a table with the name column pinned and no label per cell (`20261229-110225`). Characters answers "how is my whole roster doing", Overview the single Character (same decision). Cadence: likely per session.
- **Above the fold:** the table: one dense row per Character with its attention columns (training, open job slots, PI, alerts), sticky name, sortable, scrollable for 20+ Characters; search and Add in the header. Cards are the default view (`Characters.tsx:1751`) and the choice is remembered per device (`charactersViewMode`), so a first visit opens on cards, not the scan view.
- **Not for:** one Character's full state (Overview); changing a Character's grants (Settings › Permissions).
- **Sources:** owner, 2026-10-11 (attention scan in the table is the main reason; desktop use); decisions above; #1764, #2318.
- **Unconfirmed:** per-session cadence.

### Mobbin brief

- **Fit:** medium: an account roster with status chips, grouping and a switcher is generic; the attention signals are EVE-specific.
- **Analog apps:** Vercel (projects dashboard), Netflix (profile picker), Slack (workspace switcher), Google (account switcher).
- **Screen queries:**
  - `web: dense table of accounts with a sticky name column, sortable numeric columns and status columns with countdowns`
  - `web: grid of account cards each with avatar, name, organisation and status chips, starred cards first, with search and filter chips above`
  - `ios: account switcher list that returns the user to the screen they came from after picking one`
- **Flow queries:** `web: create a group and move items into it from each card's dropdown`
- **Mobbin won't help with:** the attention signals themselves: a skill queue idle or ending, PI extractors stopped, free industry job slots. What counts as "needs attention" comes from EVE, not from an analog app.

## Controls

Header: Refresh all icon (tooltip "Pulls live data for every character. This may take a moment for a large roster."; `aria-disabled` + spinner while running, guard in handler); Add split button: "Add" (icon only below `sm`) -> `beginAddCharacterLogin()` (whole Base Grant, not unioned with the active Character, #295); caret menu "Add with specific permissions..." -> `CustomizePermissionsDialog` (`auth-login.md`).

Filter bar (`FilterBar` funnel + search "Name or corporation..."): queue chips Training / Ending soon / Paused / Idle (toggle); Corporation `Select` (only with more than one corp, or when URL set one so it can be cleared); Group `Select` (only if groups exist; includes Ungrouped; stale id stays visible); chips Starred only, Has alerts; Sort by + direction. Table-only actions: Columns, export menu. Below: "New group" (inline input; Enter creates, Esc cancels, blur creates), density `Select` (Compact 0.875, Cozy 1, Comfortable 1.125, Spacious 1.25; app-wide text size, same as Settings > Display), Cards/Table toggle.

Card (`CharacterCard`): portrait (pointer-only), name button (select), "Active" label + `aria-current`, data-age dot (stalest read), corp and alliance text, star toggle (filled when starred), group `Select` (if groups exist), danger remove x, chips SP, ISK, Queue, Alerts (if > 0). Starred first within a section, chosen sort underneath. Group header (card only): name (double-click rename), up/down (disabled at ends), rename, delete (modal: characters become ungrouped); empty group text. Grid `sm:2 / lg:3`.

Table: one flat `DataTable`. Below `sm` the name column is pinned (portrait, name on up to three lines, the starred mark, More actions) and chips show one column group beside it: Jobs (open job slots, PI), Status (training, alerts, wallet, net worth, last synced, total SP, SP ready, accelerator) or All (every picked column, scrolling sideways, with arrow buttons). A chip with no picked column is hidden. Each label appears once, in the header, which stays in view and sorts on tap. Values are plain unless they need attention. The row menu there also stars a Character and moves it to a group, and the accelerator value opens its editor. Columns (default visible marked _): name_, corp, group* (only if groups exist; inline Select), spTotal, wallet* (labelled ISK), netWorth (latest Net Worth Snapshot, tooltip names its day), lastSynced*, training* (state or countdown, tooltip timestamp), accelerator (off by default, after training: "+12 · 5h 20m" for a typed-in expiry, "+12" for a guess from the attribute sheet (the bonus says an accelerator is running, so no "Yes"), "No"; a pencil always opens the shared `AcceleratorFields` popover, decision `20261101-103946`), open jobs Mfg/Sci/Rxn* (free slots; red when all idle, amber when >= half open; dash if unknown), pi* (label + countdown), spReady (only when SP monitoring on), alerts*, then three off-by-default columns for a multi-corporation owner (#6092): corporation roles (the roles that open a Corp Capability, `corpStanding.ts`; "Not granted" without the roles scope; blank for none; incl. Trader and Junior Accountant, which also open one), corporation access ("Ready", or "Missing access (n)" counting the corp scopes `corpGrantCoverage` finds missing (not worded as Permissions: they all sit in the one Corporation Permission); a `GrantMissingLink` that makes that Character active and opens Settings › Permissions at the Corporation Permission; "Ready" only with nothing missing, stricter than Corp Access `ready`, which ignores additive gaps; "Not granted" in the roles cell is plain text so the row has one fix), alerts when closed (On / Off / Needs re-authorizing from the Alerts Grant; Off and Needs re-authorizing link to Settings › Notifications; offered only with a sync backend); each sorts its gaps first on the first click. Roles are read (`useCharacterCorpStanding`, cached hour-long read, roles-scope holders only) only while a corp column shows. Then starred*. Header-click sort is separate (URL `table.sort`; a sort on a hidden column reads unsorted). Row click selects. Row menu (right-click or more-actions): Overview, Skills, Industry, Planetary Industry, Alerts (each sets active Character then navigates), danger Remove. Export file holds every data column regardless of picker, except the two corp columns (only while one shows, as only then are roles read) and alerts when closed (only with a sync backend); countdowns exported as state plus ISO UTC timestamp columns ("Training finishes", "PI expires"); SP/wallet/alerts raw numbers; open slots as numbers.

## Persistence and sync

- URL (ADR 0015): `q, sort, dir, queue, corp, group, starred, alerts, table.sort`.
- Needs-login mark (`auth.needsLogin`, device-local Dexie setting, never synced; issue #6091): every Character whose refresh grant EVE refused (`invalid_grant`), active or not. Set by any token failure (`reportTokenFailure`), survives a reload, cleared when that Character's grant works again (login, then its next token refresh) or it is removed. Nothing about it goes to the server.
- Device-local Dexie settings: view mode, visible columns (`charactersVisibleColumns`; empty list rejected to defaults; migration flag `charactersColumnsMigratedGroupRemove` adds `group`, drops retired `remove`), starred ids (`starredCharacters.ts`), groups (own `updatedAt`, no `sync.` prefix, `overviewGroups.ts`). Density = shared synced font scale. None of groups/stars sync.
- Self-heal effects prune group members and stars whose Character left the device (`Characters.tsx:1117,1133`), including sold Characters.
- Data: roster core cache-only by default (`roster.ts`, `rosterView.ts`: wallet, skills with queue-corrected SP, queue state, job-slot skills); `live: true` composes per-Character loaders with `ESI_FANOUT_CONCURRENCY`, merging rows as each finishes. Attention (`rosterAttention.ts`): job counts + PI; planets scope checked up front per Character so a 403 never raises an app-wide banner. Public info batched (`usePublicInfo.loadMany`). Alert counts from the feed.

## States

Dead login: the table's name cell, the card's name line and the Character switcher row show a warning "Log in again" button (`NeedsLoginAction`, accessible name "Log in again as <name>") that starts the re-login for that Character. The active Character's dead login still redirects here and adds the "<name> needs a new login" banner (`NeedsLoginNotice`; Dismiss hides it for this visit, the mark stays); a non-active Character never redirects or raises the shell banner. The `characterNeedsLogin` alert (notifications.md) fires once per failure. No Characters: EmptyState "No characters yet". Filters empty everything: "No characters match this search or filter". Unknown stats: "unknown"/dash. Spinner while Dexie loads. Remove failure: `Toast` 5 s, nothing deleted. No ESI error UI on refresh all.

## Scopes

Page needs none; reads wallet (`esi-wallet.read_character_wallet.v1`), skills/queue (`esi-skills.read_skills.v1`, `esi-skills.read_skillqueue.v1`), jobs (`esi-industry.read_character_jobs.v1`), planets (`esi-planets.manage_planets.v1`), corp roles (`esi-characters.read_corporation_roles.v1`) and the Corporation Permission's scopes for the corp columns; a missing scope shows as unknown or dash for that Character.

## Formulas and details

- `endingSoon`: tail finish within 24 h (`ENDING_SOON_MS`, `queueStatus.ts:226`); `unknown` (no cached queue) is not a filter option. Idle chip tone/rank respects `characterNotTraining` mute (`Characters.tsx:166-176`).
- Open slots = max (job-slot skills) - running; unknown if either missing.
- Cards carry no PI chip (`20261101-093821`); PI attention is the table's PI column.
- Picking a Character on Characters itself (no origin page) stays put; from another page's switcher it returns there (`returnPathAfterSwitch`).
- Last synced = oldest of SP, wallet, queue fetch (`characterLastSynced`).
- Select navigates to `location.state.from` unless `/characters`, else Overview (#1764).
- SP extraction: readiness and value (`engine/skills/spExtraction.ts`: 5,000,000 floor, 500,000 per extractor, count = floor((total - 5M)/500k), raw `total_sp` which excludes unallocated SP). Net per extraction = Large Skill Injector hub sell less that Character's sales tax and broker fee (`orderFees`, as a listed sell order; NPC base rates when skills are unknown) less the extractor's hub sell; no price = no value. `useExtractionPrices` serves the row, the footer, the CSV and the Overview widget. Opt-in and threshold live on the "SP extraction ready" event in Settings › Notifications.
- Skill farm check (`SkillFarmCheck`, opened from this page's ⋮ menu (`SkillFarmModal`) and by `SkillFarmButton` on the Skill points widget; needs no opt-in): 30 days for one pilot, from `engine/skills/skillFarm.ts`: extractions from the skill training now above the floor, revenue after fees, extractors, Omega PLEX (500) at the PLEX sell price, break-even PLEX price, an extra training slot (350 PLEX, no Omega), profit per extraction with its "vs 90d" position, and a table of pilots (SP Farm marked ones, else all).

## Remove character

Modal copy states local deletion and that the synced copy stays. `removeCharacterAfterSync`: flush that Character's pushes (8 s cap), then one Dexie transaction (characters, tokens, `onRemoval: 'delete'` collections, order samples, drafts, mining history, feed rows, sync bookkeeping); after: badge refresh, ESI cache purge, shared structure cache purge if roster empty, push projection rebuild/unregister, reassign active to lowest id or clear. Remote copy purged after 90 days idle. Account-wide wipes live in Settings (`logoutAll.ts`, `deleteAllCharacterData.ts`).

## Shared pieces

`CharacterHeader`: `<h1>` name, corp/alliance entity links, total + unallocated SP chips only when SP is passed (Clones; the Overview and Employment omit them), plus optional `aside` beside the name and `actions` ahead of the bell (Overview, Employment). `CharacterFilterControl`: the active Character by name, each other starred Character, then All Characters, emitting `'current'`/`'all'`. Picking a starred name makes that Character active everywhere and reads it (the Settings default field says "This character" and lists no names) (URL codec `characterFilterUrlParam.ts`, comma ids still parse; synced default `defaultCharacterFilter.ts`); used by Wallet, Assets, Contacts, Industry Active Jobs/Opportunities, Open Orders, Mining Tax tabs, Settings; hidden when the page has one Character's data (decision `20261231-002802-character-picker-names-the-active-character-and-lists.md`); one per page in `PageHeader`'s `scope` slot; its trigger is an avatar stack with no words at every width (active portrait; up to 3 faces, 2 below md, + "+N" for All, from `allCharacterIds` when the page passes its own set; corp logo), the words in its accessible name and tooltip; decisions `20260908-192806`, `20260927-072408`, `20261022-123837`.

## Tests (what they assert)

- `Characters.test.tsx`: cards from Dexie with portraits; only the active card has `aria-current` + Active; Alerts chip only with alerts; "PI Stopped" chip for an expired colony, never for `decayed`; one combined data-age badge (oldest field); idle queue warns like the alert and ranks with paused, but stays neutral when the alert is muted and sorts with unknown; corp/alliance plain text; selecting persists active and navigates to Overview.
- `corpStanding.test.ts`: roles and access values for a full-grant Director, a role holder missing a scope, no roles scope, no capability role; gaps-first ranks incl. the three Alerts states.
- `characterColumns.test.ts`: `spReady` offered only with monitoring on, `group` only with groups, `alertsWhenClosed` only with a sync backend; the #6092 columns off by default; stored lists filtered without mutation; group appended once; `remove` dropped; defaults and persistence.
- `charactersCsv.test.ts`: column order like the table with timestamps as own columns in ISO UTC; SP/wallet/alerts raw; free slots numeric; unknown blank; expired PI = stopped; SP ready past threshold.
- `removeCharacter.test.ts`: deletes every local row incl. synced collections, not other Characters'; all-or-nothing on failure; reassign/clear active; shared structure cache purged only when last; pushes once before removing but removes even if push fails; no remote call; push projection re-upload vs unregister.
- `starredCharacters.test.ts`: toggle, floats starred first preserving order, prunes departed ids, rejects malformed stored value. `groups.test.ts`: prune, add, rename, remove (ungroups), move, reorder (out-of-range no-op), sorts.

## Interview Q&A

1. Why cache-only on open? No fan-out for large rosters; Refresh all is the explicit live pull with concurrency cap (`roster.ts`).
2. Missing planets scope? Dash; checked up front (`rosterAttention.ts`).
3. Why no group sections in table? `20260927-071415`: group column instead; management card-only.
4. Add vs re-auth? Add = whole Base Grant, no union (`loginFlow.ts`).
5. Removal semantics? Local transaction + purge; remote after 90 days (`removeCharacter.ts`).
6. "Starred" not "pinned"? GLOSSARY.md reserves pinned for PI structures.
7. URL contract? Params above, ADR 0015.
8. Return after select? `from` state or Overview.
9. Dangling ids? Prune effects.
10. How do I compare my characters on a phone? The table keeps the names pinned and shows one group of columns at a time (Jobs, Status, All), so the same figure lines up down the list. A card with a label beside every value was rejected (`20261229-110225`).

## Observed gaps

- No multi-select or bulk actions; group assignment per Character.
- Table has no group management; two sort controls (`sort` vs `table.sort`).
- No manual Character ordering.
- Row-menu "Alerts" sets active Character then opens a device-wide page without preselecting the alerts Character filter.
- Refresh all shows one spinner only; no per-Character progress marker (`handleRefreshAll`). A dead login is the one per-Character failure marked ("Log in again").
- The needs-login mark comes only from token refreshes that already happen; nothing probes a token proactively.
- Re-adding an existing Character is a plain re-login with no account-wide backfill by design (`addCharacter.ts`).
- Cards are the default view (`Characters.tsx:1751`), though the table's attention scan is the main reason to open the page (owner, 2026-10-11).

## Improvement ideas

- Consider Table as the default view on desktop, or at some roster size (owner, 2026-10-11: the table scan is the main job).
- Bulk select (group/remove/star), drag ordering, per-Character refresh progress, Alpha/Omega and location on cards, sync groups and stars across devices.

## What viewers ask

### What does one skill extraction really make?

Turn on the **SP extraction ready** notification, mark the pilot as **SP Farm** and open Characters in the table view. The **SP ready** column shows what that pilot's extractions net: the injector sold by sell order at your trade hub, after that pilot's sales tax and broker fee, minus the extractor. The line above the table adds them up.

- Why: Fees depend on each pilot's skills and standings, so two pilots can make different amounts.
- Page: `/characters`
- Login: needed
- Also asked as: skill extractor profit, skill farm income
- Answer id: `skill-extraction-value`

### Is skill farming worth it?

Choose **Skill farm** in the ⋮ More actions menu beside the search box on Characters, or press **Skill farm** on the Skill points widget. It shows what 30 days of one pilot makes: injectors sold after fees, minus extractors and the PLEX for Omega. It also shows the highest PLEX price at which that still pays, and what one extra training slot would make.

- Why: Omega is the biggest cost, so a farm can look profitable until it is counted. Change the PLEX numbers if you bought on sale.
- Page: `/characters`
- Login: needed
- Also asked as: skill farm profit, break-even PLEX price, is an extra training slot worth it, should I extract now
- Answer id: `skill-farm-check`

### Can I use several characters?

Yes. Go to Characters and press **Add character** for each one. Switch between them from the character switcher, or star the ones you use most and pick them by name from the character filter at the top of a page. You can star and group them, and several pages can show all of them together.

- Page: `/characters`
- Login: needed
- Also asked as: alts, multiple characters, several characters, add character, switch character
- Answer id: `multi-character`

### How do I compare my characters on a phone?

Open Characters and pick the table view. The names stay on the left, and the Jobs, Status and All buttons above the table pick the columns beside them. Tap a column title to sort. All holds every column you picked: swipe or use the arrows. Star a character or move it to a group from the three-dot menu beside its name.

- Page: `/characters`
- Login: needed
- Also asked as: characters table on mobile, compare alts on my phone, see all columns on mobile
- Answer id: `characters-phone-table`

### What happens if I remove a character?

It is cleared from that device only. If sync is on, its synced data stays on the server until no device has synced it for 90 days, so adding it back before then restores it. With sync off, there is no server copy. Delete all data in Settings removes every character, not just one.

- Why: That way, removing a character by mistake does not lose your plans.
- Page: `/characters`
- Login: needed
- Also asked as: remove character from the app, remove character from this device, remove alt from the app, 90 days
- Answer id: `remove-character`
