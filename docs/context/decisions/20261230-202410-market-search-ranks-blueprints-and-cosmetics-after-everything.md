# Scope decisions — Market search ranks blueprints and cosmetics after everything else

_Recorded 2026-12-30._

- **Blueprints, ship SKINs, apparel, personalization and special edition items rank after every other category.** They are most of the names that share a hull's name, so by name alone they pushed ships and modules past the 50-match cap. An exact name still comes first, whatever its category.
- **No special case for typing "blueprint" or "SKIN".** Every typed word must match the name, so the word itself already leaves only those items.
- **A typo is forgiven per word, never in a word with a digit and never in one of three letters or fewer.** Those match too many other names. It applies only when nothing matches as typed.
- **Written in the app, not a search library.** MiniSearch, uFuzzy, Fuse.js and fuzzysort were compared on the market catalogue. None knows that a ship outranks its SKIN, so the ranking would be ours either way.
