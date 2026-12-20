# Pending output in Build Plan and Build Group materials (#7591)

Pilots can include personal manufacturing and reaction output in Have. The row separates assets from pending output. Both the row action and Use all ask for confirmation when the proposed quantity depends on jobs. Cancelling a job leaves the saved quantity in place until the pilot edits it.

Each character's jobs read must be at least as recent as their assets read. Only whole locations can match a delivery in a narrowed scope. ESI does not identify the destination container or hangar division reliably enough to count it there.

A Build Group takes what its member plans already plan to build off the job output, because a running sub-build is that same output. A jobs read older than the assets read is fetched again, waiting up to three seconds; past that the older read is used and counts nothing. Both times are when this app read them, not how old ESI's copy was, so a job delivered inside ESI's cache window can still be counted in both.

Members share output under the existing group claim order. Unrelated plans may count the same units, just as they can with assets. No reservation is synced. Stock Runs, invention inputs and other asset consumers continue to use on-hand stock.
