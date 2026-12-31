# Scope decisions — Market search ranks blueprints and cosmetics after everything else

_Recorded 2026-12-30._

- **Blueprints rank after every other category, and ship SKINs, apparel, personalization and special edition items after blueprints.** They are most of the names that share a hull's name, so by name alone they pushed ships and modules out of the first 50 rows. An exact name still comes first, whatever its category.
- **A search is one ranked list, not the category tree.** The tree sorted categories by name, so the best match sat in a folded branch. Each row names its category instead, and a chip per category narrows the list. The tree is for browsing with no search.
- **A new search clears the picked category.** Keeping it would hide the item just searched for.
- **No special case for typing "blueprint" or "SKIN".** Every typed word must match the name, so the word itself already leaves only those items.
- **A typo is forgiven per word, never in a word with a digit and never in one of three letters or fewer.** Those match too many other names. It applies only when nothing matches as typed.
- **Written in the app, not a search library.** MiniSearch, uFuzzy, Fuse.js and fuzzysort were compared on the market catalogue. None knows that a ship outranks its SKIN, so the ranking would be ours either way.
