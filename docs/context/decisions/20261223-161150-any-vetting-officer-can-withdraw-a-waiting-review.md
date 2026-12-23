# Scope decisions — Any vetting officer can withdraw a waiting review request

_Recorded 2026-12-23._

- **Any officer who can vet may withdraw, not only the one who asked.** The officer who asked may
  have left the corp or stopped playing, and the request would then sit in the queue for good. The
  record names who withdrew it, so nothing is hidden. The one exception is the member the request
  is about: an officer cannot withdraw a request about themselves, they decline it like any member.
- **Only while it waits for the member.** Once the member shares, the report is closed by a
  sign-off, never by Withdraw, so an officer cannot make a report they read disappear. The server
  checks the state and writes the change in one transaction: when the member shares at the same
  moment, one of the two wins and the other is told why.
- **What a withdrawal does.** The request moves to Decided as Withdrawn and is deleted 30 days
  later, like a decided review. Anything the member had added but not shared is deleted at once.
  The member gets no mail, and can be asked again right away. A member who still has the page open
  is told that the corporation withdrew the request.
- **Undo is held in the browser, not on the server.** The row goes at once, and the server is told
  only when the Undo toast ends (8 seconds), like every other deferred write (DESIGN.md "Exception:
  deferred-commit Undo"). Undo therefore sends nothing, and no un-withdraw action exists. Leaving
  the page, hiding the tab or closing it sends the withdrawal at once. If the browser dies before
  that request gets out, the review stays waiting and can be withdrawn again. If the server
  refuses, the row comes back with the reason.
- **"Left the corp" is a label, never an action.** The officer's browser asks EVE's public
  affiliation lookup for the members under review for a promotion, and shows the new corporation's
  name. No scope is added, nothing about it is stored on our side, and nothing is withdrawn
  automatically: a member can come back, and EVE itself updates the lookup only about once an hour.
  An answer older than ten minutes is asked for again before a label shows, and when the lookup
  does not answer, no label shows. Applications get no label, since an applicant is not in the
  corp yet.
- **A refusal is told on the Vetting pages only.** It shows as an error toast there. An officer who
  has already left Vetting when the server refuses is not told; the request is still in the queue
  when they return.
- **Ruled out:** a confirm dialog (Undo covers a slip), withdrawing several at once, a reason field,
  and an automatic clean-up of old requests.
