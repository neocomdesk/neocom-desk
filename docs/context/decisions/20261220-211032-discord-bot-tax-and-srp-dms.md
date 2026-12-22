# Scope decisions — Discord bot: tax and SRP DMs (issue #7639)

_Recorded 2026-12-20 · issue #7639._

- **The Late notice DM is queued when the notice is issued, not when its EVE mail is sent.** The EVE mail goes from the officer's browser, so the server only sees issuance. Issuing is already held to the book's cooldown, so the DM is too. The EVE mail is unchanged and always goes.
- **A final statement (closing a guest's account) also DMs.** It is a Late notice of kind final.
- **SRP DMs go on approve, reject and paid only.** A changed amount is not a change of state and sends nothing.
- **DMs wait in a server-only outbox (`discordDms`) that the 15-minute Discord run drains, one second apart.** Each is tried once and then deleted, whatever happened: sent, DMs off, not linked, or refused by Discord. One left more than two days is dropped unsent.
- **The recipient is found through the Player.** A notice or claim names a Character that may be an alt; any linked Discord account of the same Player in the corporation's server gets it, unless that account turned the kind off.
- **The opt-out is per Discord Link and kind** (`dmOff.lateNotice`, `dmOff.srp` on the link), shown as two checkboxes per server in Settings, Characters. Both are on by default. Linking the same account again keeps them.
