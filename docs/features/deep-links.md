# Deep links

User goal: an outside tool (a chat bot, a stream overlay, a Discord message) builds a link to one item from its EVE ids alone, by template, and anyone who clicks it sees that item, logged in or not. No Share Link is minted and nothing is stored: the URL carries everything.

Production base `https://neocomdesk.com`, develop `https://dev.neocomdesk.com`. Every link below opens for a **Visitor** (no Character added): the routes are outside `RequireCharacter`, or marked `visitor` in `ROUTE_REQUIREMENTS` (`src/app/routeScopes.ts`), or are the `?info=` layer, which `InfoModals` mounts over every route (`src/app/App.tsx`). Data comes from public ESI, zKillboard, Fuzzwork and the SDE, never a token.

## URL templates

| Item                                  | Template                                                          | Opens                                                                                                                                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Killmail                              | `/?info=killmail-<killmailId>-<hash>`                             | Killmail dialog (ESI `GET /killmails/{id}/{hash}`)                                                                                                                                                                       |
| Kills near a killmail                 | `/?info=killmail-<killmailId>-<hash>&infoTab=nearby`              | Its Kills nearby tab: map and kills an hour either side (zKillboard related)                                                                                                                                             |
| Killmail, id only                     | `/?info=killmail-<killmailId>`                                    | Same; the hash is looked up on zKillboard first                                                                                                                                                                          |
| Item (any type: ship, module, ore)    | `/?info=type-<typeId>`                                            | Item Detail: Info (description, skills, Made from, Used in, fitting, resistances), Market                                                                                                                                |
| Character / corporation / alliance    | `/?info=character-<id>`, `corporation-<id>`, `alliance-<id>`      | Show Info (public info, zKillboard figures, employment)                                                                                                                                                                  |
| Faction                               | `/?info=faction-<factionId>`                                      | Show Info                                                                                                                                                                                                                |
| Skill                                 | `/?info=skill-<typeId>`                                           | Skill Detail                                                                                                                                                                                                             |
| System / region / station / structure | `/?info=place-<id>`                                               | Place info (system security, region)                                                                                                                                                                                     |
| Ship fit from ship DNA                | `/share/fitting?fit=<url-encoded DNA>`                            | Shared fitting view at all skills V, e.g. `fit=587%3A2873%3B1%3A484%3B3%3A%3A`                                                                                                                                           |
| Ship fit from EFT text                | `/share/fitting?fit=<url-encoded EFT block>`                      | Same                                                                                                                                                                                                                     |
| Ship fit of a killmail's victim       | `/share/fitting?fit=<url-encoded zKillboard or ESI killmail URL>` | Same                                                                                                                                                                                                                     |
| Ship fit from a Fitting Share Code    | `/share/fitting?f=<code>`                                         | Same (the canonical form `?fit=` redirects to)                                                                                                                                                                           |
| Market order book                     | `/market/browser?type=<typeId>&hub=<hub>`                         | Market Browser at a Trade Hub: `jita`, `amarr`, `dodixie`, `rens`, `hek`                                                                                                                                                 |
| Market order book, by region          | `/market/browser?type=<typeId>&region=<regionId>`                 | Market Browser over one region (`region=all` for every region)                                                                                                                                                           |
| Market price history                  | `/market/browser?type=<typeId>&hub=<hub>&browser.itemTab=history` | Price history tab                                                                                                                                                                                                        |
| Winter Nexus storms (event only)      | `/share/map?colorBy=winterNexus`                                  | Star Map: ships lost to storm Sansha in 24 hours; add `&system=<id>` or `&region=<id>`                                                                                                                                   |
| Battle Report                         | `/battle/<System>/<YYYY-MM-DD-HHMM>`                              | Travel › Battles: who fought, on which side, and what they lost. EVE time, any minute of the fight; spaces in a system name become `_`. Optional `&sides=<id>.<id>_<id>`: alliance or corporation ids, `_` between sides |
| Faction warfare: one warzone          | `/travel/faction-warfare?war=<war>`                               | `amarr-minmatar` or `caldari-gallente`; add `&system=<id>` to highlight a system                                                                                                                                         |
| Faction warfare: one insurgency       | `/travel/faction-warfare?war=<pirates>`                           | `guristas` or `angel`; add `&system=<id>` to highlight a system                                                                                                                                                          |
| Industry: build cost and profit       | `/industry?product=<productTypeId>`                               | Opens the viewer's Build Plan for that product, creating one if they have none                                                                                                                                           |

`?info=` works on any path, so `/market/browser?type=34&info=type-34` is valid too. On `/` it is carried through the redirect: a Visitor lands on the landing page with the dialog open, a signed-in pilot on Overview with it open (`Root`, `src/app/App.tsx`). Closing the dialog leaves the page under it.

`?fit=` takes anything the Fittings loader reads (`loadFittingFromText`): EFT, ship DNA, a zKillboard or ESI killmail URL, an EVE Workbench fit URL, an eveship.fit URL or a Neocom Desk fitting URL. It is turned into a Fitting Share Code and the address is replaced with `?f=<code>` (`FittingTextRedirect`, `src/routes/FittingShared.tsx`). Text that is no fit shows "This link isn't valid". A signed-in pilot goes on into the fitting editor, as with `?f=`.

`/industry?product=` writes a Build Plan into the viewer's own data (a Visitor's stays on their device). A second click reuses the plan. For a read-only look at what an item is made from, `/?info=type-<typeId>` shows Made from.

## On the stream: `embed=1`

Add `embed=1` to any link here (`/?info=type-34&embed=1`, `/share/map?colorBy=shipKills&embed=1`) to open it in **stream mode**, made for a browser source on the show, whose page area is 1480x980:

- No menu, page header, tabs, buttons, login prompt or scrollbar, on any page.
- The page, or the dialog over it, fills the whole window; the system panel on the map stays a side panel. The show puts its name, logo and caption outside it.
- Text is about 160% at 1480px wide and scales with the window, whatever text size is stored.
- An item or a shared fit is a summary, not the whole page: a large picture or the fitting ring beside the few figures worth talking about. The full lists stay on the normal page.
- A read that failed or found nothing shows a blank frame, not an error.
- `/` shows only the `?info=` dialog, never the landing page or a signed-in pilot's Overview.

Use a browser with no Character added: a signed-in one still opens `/share/map` and `/share/fitting` in the app with that pilot's data. The boot script `stream-mode-boot` (`index.html`) marks `<html>` for the whole page load, `isStreamMode()` (`src/lib/streamMode.ts`) reads the mark, and the Tailwind variant `stream:` styles for it. Decision: `docs/context/decisions/20261224-014618-stream-mode-hides-controls-and-login-prompts-for.md`.

## News

The app has no news or patch-notes page. Link `https://www.eveonline.com/news` (and its articles) directly.

## Not covered

- Wars, contracts and a character's killboard have no deep link of their own; Show Info on the character, corporation or alliance is the nearest.
- A killmail link without its hash depends on zKillboard knowing the kill.

## Tests assert

- `src/app/App.test.tsx`: `/?info=` survives the redirect to `/login` (signed out) and to `/overview` (signed in).
- `src/routes/FittingShared.test.tsx`: `?fit=` opens the fit and replaces the address with its `?f=` code; text that is no fit is an invalid link; a failed read offers Try again; a pilot with a Character goes into the editor.
- `src/features/fittings/fittingShareCodeFromText.test.ts`: fit text becomes a Fitting Share Code; a code stays a code; non-fit or oversized text gives none.
- `src/lib/entityInfo.test.ts`: the `?info=` grammar.
- `src/app/streamModeBootScript.test.ts`: `embed=1` turns stream mode on before the text scale and landing gate run.
- `e2e/streamMode.spec.ts`: each page the show opens has no login prompt, menu or tab and stays inside the frame; a killmail that can't be read shows no error; the kills near a killmail open from their own link.
