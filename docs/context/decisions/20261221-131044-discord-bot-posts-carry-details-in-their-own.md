# Scope decisions — Discord bot posts carry details in their own card

_Recorded 2026-12-21._

- **The Fleet Op post, its "starts soon" post, the moon pop post, the officer SRP claim post and the corp loss post carry their own detail card (a Discord embed).** Members of the server may see those details. Vetting posts are unchanged, as are the structure and digest posts.
- **The message text of those posts holds no app URL.** The card's title is the link, so Discord builds no second preview. `SUPPRESS_EMBEDS` is not used, since it would hide our card too.
- **A pasted link to a members-only page stays plain.** A link preview is public to anyone with the URL, so it gets no Fleet Op, claim or schedule details.
- **The card's SRP line says whether the posting corporation has SRP on.** A corporation or alliance op has no reimbursement terms of its own.
- **A post is never edited.** It is sent once, so a card shows the op as it stood when it was posted.
