# Scope decisions — A Community connects its own Discord server (issue #8050)

_Recorded 2027-01-01 · issue #8050._

- **Community connections are stored apart from corporation installs** (`discordCommunityInstalls`, `discordCommunityGuilds`, `discordCommunityClaims`, server-only). One server can hold one corporation and one Community; no corporation or Discord Link is needed.
- **Only the Community admin connects and configures it, with Manage Server in Discord.** Every post re-checks that the connecting admin is still the admin; after a transfer or a new owner, posting pauses until someone reconnects.
- **Everything starts off:** no channel is picked, Pledge updates are off, and pilot names and locations (delivery and form-up) are left out. Free-text terms are never posted.
- **Posts are new Requests, new Community Fleet Ops and join requests,** once each, mentioning nobody. With Pledge updates on, a new Pledge edits the Request's post. A later change to a Pledge, or an edit or close of a Request, does not edit it until the next new Pledge. A post record lives 30 days from its last edit; after that the post is left as it is.
- **Community Fleet Op posts have no sign-up buttons,** because buttons need a Discord Link to a corporation.
- **Delivery progress and a weekly summary of shared libraries are deferred:** nothing reliably says what is newly shared.
- **The bot leaves a server only when neither a corporation nor a Community uses it,** on disconnect in the app or when the Community is deleted. When the connection goes another way (the connector leaves the Community or deletes their data, or `/neocomdesk disconnect`), the bot stays in the server.
- **Two Pledges at the same moment can leave the post one behind** until the next Pledge. Accepted.
