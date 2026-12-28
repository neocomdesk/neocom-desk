# Scope decisions — Public map and pasted-scan pages give way to the app pages

_Recorded 2026-12-28._

- **A page the app already opens to visitors gets no public copy.** `/share/map` redirects to Travel › Map (dropping `follow`), and a paste on the front page opens Travel › Pilot Lookup or Market › Appraisal directly. `/share/dscan`, `/share/local` and `/share/appraisal` are gone; they never held a link anyone could send.
- **The Star Map system panel is the same for everyone**, so a logged-out link shows what the Travel tab shows a visitor. Stream mode (`embed=1`) still leaves out "Jumps from you".
- **Copy link and the sitemap keep `/share/map`**, which has its own link preview card and needs no change to links already sent.
