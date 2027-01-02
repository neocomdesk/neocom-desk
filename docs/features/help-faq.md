# Help and FAQ

Route `/help` (`src/routes/Help.tsx`), a footer-group page (`src/app/navDestinations.ts:257`; `mobileTab: false`, reached from the rail footer or the phone More sheet; UNGATED, `src/app/routeScopes.ts:81`). Tabs from `HELP_TABS` (`src/app/pageTabs.ts:66`), one mounted page instance, tab in the URL path: `/help/shortcuts` (default, `/help` opens on it), `/help/videos`, `/help/faq`, `/help/changelog`, `/help/support`. Legacy redirects (`src/app/legacyPaths.ts:11-13`): `/settings/shortcuts` -> `/help/shortcuts`, `/settings/faq` -> `/help/faq`, `/settings/help` -> `/help/support`. Help is not a setting (scope decision `20261002-145653-lp-store-under-market-pilot-lookup-its-own`; shortcuts moved here by `20261002-165816-shortcuts-move-to-help-always-on-and-lose`). Prose width `max-w-3xl`.

Command palette (`src/features/commandPalette`) is covered elsewhere; here only its link to Help: the `?` key and the palette's shortcuts command both land on `/help/shortcuts`.

| Tab | Component | Content |
| --- | --- | --- |
| Shortcuts | `src/features/help/ShortcutsPanel.tsx` | Every key the app answers to, from the same array that dispatches them |
| FAQ | `src/features/faq/FaqPanel.tsx` (+ `whatWeStore.ts`) | collapsible questions, one of them "How do I find skills to train?"; "what we store" commitments |
| Videos | `src/features/videos/VideosPanel.tsx` | help video clips |
| Change log | `src/features/help/ChangelogPanel.tsx` | release entries, newest open |
| Support | `src/features/help/HelpPanel.tsx` | Send feedback, Discord, source, say thanks |

## Purpose and user goal

"How do I do this faster, and what do you do with my data?" A pilot comes here for the keys and paste tricks, the "What we store" commitments, or how to report a bug. Help is not a setting (`20261002-145653-lp-store-under-market-pilot-lookup-its-own`).

- **Top jobs (ranked):** 1. "Which keys and pastes does the app answer to?" (Shortcuts, the default tab). 2. "What syncs, what stays here, and what do you change in EVE?" (FAQ, `20260907-205018`). 3. "Where do I report a bug or idea?" (Send feedback, or Discord).
- **Device and cadence:** desktop primary (owner, 2026-10-11), occasional; the keyboard and the client paste routes it documents are desk tools. Phone parity: footer page with `mobileTab: false`; on a phone it is a More sheet row.
- **Above the fold:** tab bar (Shortcuts, Videos, FAQ, Change log, Support) and the first panel of the open tab.
- **Not for:** changing anything (Settings); per-page help (InfoTooltips on each surface).
- **Sources:** owner, 2026-10-11 (desktop primary, phone for one-off lookups); decisions `20261002-145653-lp-store-under-market-pilot-lookup-its-own`, `20261002-165816`, `20260907-205018`.
- **Unconfirmed:** the job ranking.

### Mobbin brief

- **Fit:** high. Shortcut references, FAQs and support pages are generic.
- **Analog apps:** Linear, Notion, Signal, Stripe.
- **Screen queries:**
  - `web: keyboard shortcuts reference listing actions with key chips in two columns`
  - `web: FAQ page with collapsible questions and a link to the privacy policy`
  - `web: support page with a community chat link and a source code link`
- **Flow queries:** none.
- **Mobbin won't help with:** nothing notable.

## Shortcuts tab

Three panels (Keyboard shortcuts, Paste anywhere, On a page), definition lists (two columns from `md`, one on phone), each row = description + `<kbd>`.

- "Keyboard shortcuts": first row "Open the command palette" with the chord (Cmd+K on Apple platforms via `isApplePlatform`, Ctrl K otherwise; `commandPaletteDisplayKey`; not a `SHORTCUTS` row, fires inside text fields). Then every `SHORTCUTS` entry (`src/lib/shortcuts.ts`): `G` then `C` switch character, `O` Overview, `M` Market, `I` Industry, `W` Wallet, `P` Planetary Industry, `A` Alerts, `T` Mining tax, `S` Settings (rendered as two keys joined by "then"), `?` show this list (allows Shift), `Esc` close the open dialog (native, no handler). Dispatch in `app/useKeyboardShortcuts.ts`. The `G` sequences and `?` follow the Settings › Display "Single-key shortcuts" switch; when off the panel says so and dims those rows (Esc and the palette chord stay live).
- "Paste anywhere": hint that outside a text field a pasted fit, skill plan or item list opens where it belongs; rows Paste (Cmd/Ctrl V), zKillboard link -> "Opens the fight in Battles", fitting (EFT text or a link) -> "Opens in Fittings", Item list -> "Opens in Appraisal", Skill plan -> "Opens in the Skills planner" (`app/GlobalPasteRouter.tsx`).
- "On a page": "These work inside text boxes too. Every fitting edit is in the address bar, so your browser's Back button is undo." Rows: save fitting (Mod+S), save as new copy (Mod+Shift+S), submit a pasted list or fit (Mod+Enter, any paste box).

## FAQ tab

- Intro: "We store what you make in the app. What we read from EVE stays on this device."
- 8 `FaqItem` disclosures (`aria-expanded`, `aria-controls`; all closed; independent open state; question set body-size, `rowInteractiveClassName`):
  1. What syncs between my devices? (`WHAT_WE_STORE_GROUPS` "synced"): Skill Plans; Build Plans; Production Runs (with linked sales/orders); Market Quickbar; pinned stations/structures in Assets; PI resource picks; Moon Mining payees and assignments (incl. the ore and ISK snapshot); saved Fittings (name + share code); already-seen alerts (kept 30 days); synced preferences with sub-bullets (notifications, defaults, industry, market, skills incl. Alpha/Omega, fittings, PI and mining tax, layout incl. Overview cards and hidden nav pages, travel and Route Safety). Filed under each character's EVE ID, never a name or email.
  2. What stays on this device? ("local"): all ESI character data (assets, wallet, contracts, mail, contacts, clones, calendar, skills, queue, jobs, colonies); corporation data; market prices/books/LP stores; a year of mining ledger; the EVE login token (never leaves); display settings and remembered sorts/filters/sections; Ansiblex jump gate list.
  3. Does Neocom Desk change anything in EVE? The seven writes (mail read flag, calendar response, mail send, Fitting save, autopilot waypoints, Open in EVE, fleet invite). Text `settings.faq.store.notes.writes`.
  4. How do I delete my data? Settings > Backup & removal > Delete all data (remote then device); Log out of all characters clears the device only; plus the removal note (removing a Character clears the device only; remote copy deleted after 90 days idle).
  5. How do I force an update? Settings > App & storage > Update now (checks and reloads).
  6. What notifications arrive when the app is closed? Only alerts with a time known ahead (skill level done, training stopped/queue ending, industry job done, courier due, clone jump ready, PI extraction/expiry, calendar start, structure low fuel, EVE timers); everything else needs the app open; push stores token, character IDs and 72 h of alert text; turn on in Settings > Notifications.
  7. Do you collect crash reports? Error and page only; no IPs; no request/response bodies; EVE tokens stripped.
  8. How do backups work? Password-encrypted file incl. login tokens, written only on button press, saved where the pilot puts it, never seen by the app.
- Footer: link to `/privacy.html` ("Full details are in the Privacy Policy") and a link "Support" to `/help/support` ("Bug, question or idea?").
- `whatWeStore.ts` is a user-facing commitment: it must match `sync/syncedCollections.ts` (each declaration names its `faqItem`, so a mistyped id fails to compile), the `SYNCED_SETTING_KEYS` allow-list (`sync/syncedSettings.ts`) and Sentry config (`instrument.ts`). Decision `20260907-205018-what-we-store-the-faq-tab-as-a.md`.
- No status colours: "synced" vs "stays on this device" is said in words (DESIGN.md 6, 7).

## Change log tab

`src/features/help/ChangelogPanel.tsx`: one collapsible row per release, newest first and open, the rest closed. Entries come from `src/features/help/changelog.md` (loaded when the tab opens) and are English in every language. `/change-log` adds entries and `scripts/post-changelog.mjs` posts the newest to Discord (decision `20261227-125337`).

## Support tab

Three `Panel`s of prose with `Trans` (links mid-sentence):

- "Bugs, ideas and chat": a **Send feedback** button and a Discord link (`DISCORD_URL`, `ExternalLink`); hint to include steps and expected result.
- "Source code": open source on GitHub (`REPO_URL`), pull requests welcome; hint to report bugs/ideas here or on Discord, not GitHub.
- "Say thanks": in game "Mero Otichoda"; donations welcome, never expected; app stays free.

## Send feedback

`src/features/feedback`. A dialog (Bug, Idea or Other; message up to 1500 characters; optional Discord name; the page, which the sender can remove) opened from the rail footer, the phone More sheet, this tab, the command palette and the error screens. No login needed. The page is the route pattern, never a share code or id; from Help it is the last page visited before it, and none if there was none. Success closes with a toast; a failure keeps the text and offers Copy, Try again and Discord.

Server: the `submitFeedback` action of `alertsCall` posts to the webhook in the `FEEDBACK_WEBHOOK` secret with mentions off. Limits: 10 per IP a day, 200 a day in total (`feedbackLimits`).

## Persistence, scopes and states

No ESI, no scope, no Dexie, no URL state beyond the tab path; only Send feedback reaches a server (below). Static strings (`settings.faq.*`, `settings.help.*`, `shortcuts.*` in `en.json`) plus the `SHORTCUTS` array. FAQ open/closed state is component-local (all closed on load). States: none, except the Change log and Videos tabs, which load. Mobile: lists collapse to one column. `docs/DESIGN.md` 6c governs link/disclosure styling; `public/privacy.html` and `public/data-credit.html` (login footer; privacy also from the FAQ) and `public/delete-data.html` are the other user-facing statements.

## Decisions

`docs/context/decisions/20261002-145653-lp-store-under-market-pilot-lookup-its-own.md` (Help is a page, not a setting), `20261002-165816-shortcuts-move-to-help-always-on-and-lose.md` (shortcuts here), `20261016-121137-shortcuts-become-g-sequences-with-an-off-switch.md` (G sequences, with an off switch), `20260907-205018-what-we-store-the-faq-tab-as-a.md`, `20261002-145653-go-to-button-opens-the-command-palette.md`; ADR 0015 (tab is a path segment).

## Tests assert

- `HelpPanel.test.tsx`: Support has the "Bugs, ideas and chat" panel with a Discord link (`DISCORD_URL`, `target=_blank`, `rel` has `noopener`); "Source code" links `REPO_URL` the same way and says report bugs and ideas here or on Discord, not GitHub; "Say thanks" names Mero Otichoda and says donations are "never expected".
- `FaqPanel.test.tsx` ("What We Store"): every synced collection in the registry maps to an existing FAQ line and every synced line maps to a collection; synced lines keep their reading order; every synced setting key has words in the FAQ; questions render closed (`aria-expanded=false`), exact question count, delete and update questions exist; opening renders every group and line once; how-to answers say where to go ("Update now", push kinds text); exactly two groups and no group listing things we do not hold; states the cases where something leaves the device (push, crash reports, writes to EVE); says when a removed character's synced copy leaves our servers; does not claim EVE data is uploaded; points to the Help Support tab.
- `legacyPaths.test.ts`: `/settings/faq` -> `/help/faq`, `/settings/help` -> `/help/support`; unknown paths and prefix-only matches are left alone.

## Observed gaps

- FAQ does not name Characters-page groups or stars (device-local, user-created) or the Customize-permissions selection; "preferences" line only covers display settings and remembered sorts/filters/sections. `whatWeStore.ts` has no entry for them.
- The "Single-key shortcuts" switch (Settings › Display) is the WCAG 2.1.4 answer for the `G` sequences and `?`; they are not remappable (decision `20261016-121137`).
- Shortcut list is static (rendered from the `SHORTCUTS` array, no per-context filtering); the only page-level shortcuts documented are the "On a page" rows (the `G` sequences are global and listed in the first panel) (Mod+S and Mod+Shift+S are Fittings-only).
- No search or anchor links within FAQ; open state is local (not in URL), so a specific answer cannot be linked (only the tab: `/help/faq`).
- Support tab shows no version/build number or diagnostics copy.
- No Help entry for per-page behaviour (e.g. what a card or column means); only InfoTooltips on individual surfaces.

## Interview Q&A

1. Where do Help tabs live in the URL? `/help/shortcuts|videos|faq|changelog|support`, one page instance (`pageTabs.ts:66`); legacy `/settings/*` redirect (`legacyPaths.ts`).
2. Why is Help separate from Settings? Help is not a setting (decision `20261002-145653`); shortcuts moved here (`20261002-165816`).
3. Are shortcuts configurable? Only on or off (Settings › Display › Single-key shortcuts, this device); no remapping.
4. How is the FAQ kept honest? `whatWeStore.ts` mirrors `syncedCollections.ts` (typed `faqItem`), `SYNCED_SETTING_KEYS` and Sentry config; decision `20260907-205018`.
5. What syncs vs stays local? See FAQ answers 1-2 above; ESI data and tokens never sync.
6. What does the app write to EVE? Six writes listed in FAQ 3 and on Login.
7. How do you delete data? Settings > Backup & removal; remote purge then device wipe; removal leaves remote 90 days.
8. What reaches us from a push device? Token, character IDs, next 72 h of alert text.
9. How do you get an update now? Settings > App & storage > Update now.
10. Which shortcut opens the palette? Cmd/Ctrl+K (works in text fields); `?` opens Shortcuts.

## Improvement ideas

- Add FAQ entries for groups/stars and Customize permissions storage.
- Deep-linkable FAQ items; search; build/version number on Support.
- Per-page contextual help.

## What viewers ask

### What is Neocom Desk?

A free companion app for EVE Online that runs in your browser. It covers skills, fits, market, industry, PI, mining, travel, mail and corp tools for all your characters, plus alerts.

- Why: It exists to replace a pile of single-purpose tools with one app that knows your characters.
- Page: `/`
- Login: not needed
- Also asked as: what is neocom desk, what does it do, what is this app
- Answer id: `what-is`

### Is it free?

Yes. It is free and open source. Donations are welcome but never expected.

- Page: `/help/support`
- Login: not needed
- Also asked as: free, cost, price, premium, subscription, open source
- Answer id: `cost`

### I am new. Where do I start?

Start with the New to EVE part of the FAQ. Then use the ship tree to pick a ship, follow an official career path in Skills, and paste your loot into Appraisal to see what it is worth.

- Page: `/help/faq`
- Login: not needed
- Also asked as: new player, beginner, start, alpha, newbro
- Answer id: `new-player`

### Where can I get help or report a bug?

Press **Send feedback** at the bottom of the menu, or under More on a phone. You do not need to log in. You can also chat on our Discord, linked in **Help & FAQ** under **Support**, where the FAQ, shortcuts and videos are too.

- Page: `/help/support`
- Login: not needed
- Also asked as: help, bug, report, discord, suggest, feature request, idea
- Answer id: `help`

### What languages does it have?

English, German, Spanish, French, Japanese, Korean, Russian and Chinese. Change it at the bottom of the front page.

- Page: `/`
- Login: not needed
- Also asked as: language, german, french, spanish, russian, chinese, japanese, korean
- Answer id: `languages`

### Why does it look like EVE?

The dark, dense look follows EVE's own Photon interface, so it feels familiar next to the client.

- Page: `/`
- Login: not needed
- Also asked as: dark mode, design, light mode, looks like eve
- Answer id: `dark-look`

### Is it safe to log in?

You log in on EVE's own page, so it never sees your password. A normal login can only read. You choose what to share, and you can cancel it any time on EVE's site. It is open source too, so you can check it yourself. It is an independent app, not made or endorsed by CCP.

- Page: `/help/faq`
- Login: not needed
- Also asked as: is it safe, safe, safe to log in, trust, trust this app, trust you, legit, made by ccp, is it a scam, sketchy
- Answer id: `trust`

### Does it see my EVE password?

No. You log in on EVE's own official login page, and Neocom Desk never sees or stores your password. EVE shows you the full list of permissions there before you approve anything.

- Page: `/help/faq`
- Login: not needed
- Also asked as: password, my password, see my password, login details, credentials, phishing, two factor, official login
- Answer id: `password`

### Why does it ask for so many permissions?

EVE only grants permissions at login, so a normal login asks for everything the pages can read. Only skills, the skill queue and structure lookup are required. Want to share less? Pick **Log in with custom permissions** on the login page and untick the rest. A normal login asks for nothing that changes your game.

- Why: Asking once means you do not go back to EVE for every page you open.
- Page: `/help/faq`
- Login: not needed
- Also asked as: permissions, so many permissions, many permissions, why permissions, scopes, esi scopes, access to my character, too many permissions
- Answer id: `permissions`

### Why does it need my wallet and assets?

To show them to you. Wallet is for your balance, journal and transactions. Market orders, contracts and assets fill the pages with those names. It can only read them. You can untick any of these at login, and the parts of the app that need them will say so.

- Page: `/help/faq`
- Login: not needed
- Also asked as: need my wallet, see my wallet, read my wallet, access my wallet, why wallet, need my assets, want my assets, market orders permission, contracts permission, wallet permission, assets permission
- Answer id: `permissions-money`

### Why does it want to read my mail?

So you can read your EVE mail inside the app and be told about new mail. It is optional, so untick Mail at login if you do not want that. Sending mail is a separate permission, asked for the first time you use it. Calendar and EVE notifications are optional too. They show your events and the game's notices.

- Page: `/help/faq`
- Login: not needed
- Also asked as: read my mail, reading my mail, mail permission, why mail, need my mail, see my mail, my evemail, private mail, calendar permission, notifications permission
- Answer id: `permissions-mail`

### Why does it need industry, mining and planets?

Industry is your blueprints and jobs. Mining is your mining ledger. Planets is your PI colonies. EVE words that last one as managing your planets on its consent screen. Neocom Desk only reads it, and never touches your colonies.

- Page: `/help/faq`
- Login: not needed
- Also asked as: manage planets, manage my planets, planetary installations, manage planetary, planets permission, industry permission, mining permission, blueprints permission, change my planets, touch my planets
- Answer id: `permissions-industry`

### Why does it need my location and clones?

Location lets it count jumps from where you are. Implants, clones, contacts, standings and loyalty points fill the pages about them, and your standings set the broker fees it shows. Current ship lets D-Scan start from the ship you fly. All of it is optional.

- Page: `/help/faq`
- Login: not needed
- Also asked as: track my location, see my location, want my location, need my location, location permission, clones permission, contacts permission, standings permission, current ship permission, implants permission
- Answer id: `permissions-character`

### Why does it ask for corporation permissions?

They open the corporation pages: wallet, jobs, assets, members, structures and moons. It can only read what your in-game corporation role already allows. Without a role such as Director or Accountant, those pages have nothing to show. You can untick Corporation at login.

- Page: `/help/faq`
- Login: not needed
- Also asked as: corporation permission, corp permission, corp permissions, corporation permissions, corp data, corporation data, read corp wallet, spy on my corp
- Answer id: `permissions-corp`

### What are the smaller permissions for?

Killmails lists your own losses, so you can file one for ship replacement. Mercenary dens, Military Campaigns and Faction Warfare fill their Overview widgets. Fleet shows who is in your fleet, only while you are fleet boss. Structure markets reads the market in player structures you can use, so Market can show their orders. All of these are optional.

- Page: `/help/faq`
- Login: not needed
- Also asked as: killmails permission, fleet permission, structure market permission, mercenary dens permission, faction warfare permission, jump fatigue permission, smaller permissions, other permissions
- Answer id: `permissions-other`

### Can it change anything in my game?

Only when you use it for that, and a normal login does not allow it. The list is: send, mark or delete mail, answer calendar invites, save fits, set waypoints, open windows in your client, and invite pilots to your fleet. Each is asked for the first time you use it.

- Page: `/help/faq`
- Login: not needed
- Also asked as: change anything, change my game, write to eve, do things on my account, control my character, act for me, send mail as me, write permission, write permissions, edit my character
- Answer id: `permissions-write`

### Can it take my ISK or items?

No. None of the permissions it asks for can send ISK, move items, place orders or accept contracts. It reads your data, and the few things it can write are mail, calendar replies, saved fits, waypoints, opening windows and fleet invites.

- Page: `/help/faq`
- Login: not needed
- Also asked as: take my isk, steal my isk, steal my items, steal my stuff, steal, app steal, spend my isk, hack my account
- Answer id: `permissions-isk`

### Which permissions can I say no to?

All except skills, the skill queue and structure lookup. If you leave one out, the page that needs it tells you what is missing and gives you a button to grant it. The rest of the app carries on. You can add more later in Settings, under **Permissions**.

- Page: `/help/faq`
- Login: not needed
- Also asked as: say no, decline, refuse, untick, optional permissions, required permissions, which permissions, what if i do not allow, leave out, fewer permissions, less permissions, turn off permissions, change permissions, custom permissions
- Answer id: `permissions-decline`

### Where is my data stored?

What it reads from EVE, such as assets, wallet and mail, is kept on your device. What you make in the app, such as plans and fits, syncs to its server unless you turn that off, and so does your net worth history. Things you share and corporation records are there too, and recent losses if your corporation uses our Discord bot.

- Why: Your other devices can only show the same plans if a copy is kept somewhere they can both reach.
- Page: `/help/faq`
- Login: not needed
- Also asked as: where is my data, data stored, store my data, stored, my data, what data, keep my data, personal data, privacy, privacy policy, data do you collect, what data do you
- Answer id: `data-where`

### Is my EVE login kept on a server?

Your normal login stays on your device. A few features you turn on yourself need a separate, narrower login, kept encrypted on the server: Alerts when closed, server fleet tracking, the corporation moon tax book, and corporation killmails for Directors. Turn those off and it is deleted.

- Why: Those features work while the app is closed, so something other than your device has to do the checking.
- Page: `/help/faq`
- Login: not needed
- Also asked as: login stored, store my login, login token, token, keep my login, login on a server, logged in when closed
- Answer id: `data-login`

### Do you sell my data?

No. No data is sold, none is shared with advertisers, and there are no ads in the app.

- Page: `/help/faq`
- Login: not needed
- Also asked as: sell my data, sold, sell data, share my data, advertisers, ads, advertising, adverts
- Answer id: `data-sold`

### Does it track what I do?

It counts which pages and features get used, without your name or character. You can turn that off in Settings, under **Sync & privacy**, with **Send usage statistics**. It also sends crash reports so bugs can be fixed. Those can include character or item numbers, but never your login.

- Page: `/settings/sync`
- Login: not needed
- Also asked as: track me, tracking, analytics, usage statistics, telemetry, crash reports, tracks, spying, spy on me
- Answer id: `data-tracking`

### How do I remove its access?

Go to EVE's own authorized apps page and revoke Neocom Desk there. There is a link in Settings, under **Permissions**. That cancels its access on EVE's side. To clear what is already saved, use Delete all data in Settings, under **Backup & removal**.

- Page: `/help/faq`
- Login: not needed
- Also asked as: revoke, remove access, remove its access, remove permissions, cancel access, take back, stop access, unlink, disconnect my account, authorized apps
- Answer id: `revoke`

### How do I delete my data?

Go to Settings, then **Backup & removal**, and choose **Delete all data**. It deletes your synced data from the server and clears that device. Corporation records, such as moon tax and ship replacement claims, stay with the corporation. Do it on each device you use.

- Why: Another device that is still logged in keeps its own copy and can sync it back.
- Page: `/settings/backup`
- Login: not needed
- Also asked as: delete data, delete my data, delete everything, remove account, delete my account, log out, erase, remove my data
- Answer id: `delete-data`

### What changed recently?

Open **Help & FAQ** and pick the **Change log** tab. The newest update is already open, and you can open any older one to read it. The same notes are posted to the Discord and the EVE forum thread.

- Why: Pilots can catch up on new features in one place.
- Page: `/help/changelog`
- Login: not needed
- Also asked as: what's new, patch notes, release notes, updates, change log
- Answer id: `change-log`
