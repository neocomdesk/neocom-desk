# Scope decisions — running jobs keep the materials they used, and saved finished jobs need no plan page

_Recorded 2027-01-02._

- **An in-game manufacturing or reaction job is recorded automatically** against the Build Plan that builds its product (`jobRecords`, synced): runs, and the materials and prices at that moment. There is no "mark as started" step.
- **A copied shopping list is the pilot's own numbers.** The next job of that plan takes the list's prices, and the listed units are added to Have once a job starts after it.
- **Materials a job used are subtracted from Have, never from assets.** What is still to buy is the need of the runs not yet started minus (Have less used). Asset offers add the used units back, so a consumed stock does not read as a new shortage.
- **Jobs delivered before tracking began are not recorded**, so no stock is deducted for history.
- **Saving finished jobs writes Production Runs from a dialog over the jobs list**; it does not open the plan page.
- **Sharing group stock into plans is the one write from a Build Group to a member's `materialSourcing`**, only on the pilot's press, with Undo.
- **An in-game manufacturing or reaction job is recorded automatically** against the Build Plan that builds its product (`jobRecords`, synced): runs, and the materials and prices at that moment. There is no "mark as started" step.
- **A copied shopping list is the pilot's own numbers.** The next job of that plan takes the list's prices, and the listed units are added to Have once a job starts after it.
- **Materials a job used are subtracted from Have, never from assets.** What is still to buy is the need of the runs not yet started minus (Have less used). Asset offers add the used units back, so a consumed stock does not read as a new shortage.
- **Jobs delivered before tracking began are not recorded**, so no stock is deducted for history.
- **Saving finished jobs writes Production Runs from a dialog over the jobs list**; it does not open the plan page.
- **Sharing group stock into plans is the one write from a Build Group to a member's `materialSourcing`**, only on the pilot's press, with Undo.
