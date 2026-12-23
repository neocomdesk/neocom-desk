# Scope decisions — A list with nothing in it hides its search and filters

_Recorded 2026-12-23._

- **When a list holds nothing at all, its search, column and filter controls are hidden, and one `EmptyState` says what will show there.** Controls over nothing make an empty account read as a failed search. On Assets › Ships the search box also waits until ships have loaded, so it never appears and then vanishes. This covers Assets › Ships, Assets › Move (the whole planner), Contacts and Wallet › ISK flow. It narrows [20260924-213255-searchable-tables-search-column-picker-and-filter-funnel.md](./20260924-213255-searchable-tables-search-column-picker-and-filter-funnel.md) to tables that have rows.
- **A list that a search or filter emptied keeps its controls and its "no match" wording.** The controls are the way back. Contacts hidden by the default NPC filter count as contacts, so the bar stays.
