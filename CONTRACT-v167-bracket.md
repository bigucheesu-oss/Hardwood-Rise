# v167: the whole playoff bracket on one screen, and a season's bracket in its history

Shine (Dec 31): "Add a view playoff bracket button and also have a bracket tab when seeing season history to see the bracket from that year", with a
picture of the real thing: West on the left, East on the right, the trophy and the Finals in the middle, losers gone dark.

- **The bracket** (`treeHTML(V, o)` in `ui.js`, styles `.bt-*` in `style.css`): seven columns, three rounds a side and the Finals between them. Seed, logo, wins.
  The loser of a series goes grey, your team has a gold edge, a series that is not set yet already shows whoever is through to it, and during the play-in
  seeds 1 to 6 are in place. Under it, the six play-in games. `V` is `Sim.playoffView` (this season) or `History.bracket` (a past one): same shape.
- **Tap a series** (`openSeries`): every game of it, score and whose floor.
- **VIEW PLAYOFF BRACKET** (`bracketBtn`, `openBracket`): on the home screen from the day the playoffs start until the next season does (game days, off days,
  "the season is over"), on the summer's first screen, and on the commissioner's home. LEAGUE > PLAYOFFS opens on the same bracket (BRACKET, then the two
  conference pages as before).
- **History** (LEAGUE > HISTORY, tap a season): a BRACKET tab between AWARDS and STANDINGS.
- **Data**: `book.k[season] = [[round, a, b, seed a, seed b, wins a, wins b, score a, score b, a at home...]]`, written by `keep` in `history.js` when a season
  ends. round: 1-3 the conference rounds in bracket order, 4 the Finals, 5/6/7 the play-in games (7 v 8, 9 v 10, for the 8 seed). About 1.4 KB a season.
  `History.bracket(st, season)` / `Sim.bookBracket`.
- **Seasons that ended before v167** kept no bracket. `bracket` puts one back together from what the book does have of every playoff team (seed, how far it
  went, playoff wins): that gives every series, its winner and its score exactly, and nothing more. No play-in, no game scores, and the screen says so. If the
  book's rows do not add up to a bracket, or the season is from before the book, there is none: never make one up.
- The season card and the bracket open in a wider modal (`modal({ bg: 'wide' })`), so the logos stay readable.

Tests: `node tests/bracket.js [seasons] [seed]` (kept = played, rebuilt = kept, years later, careers too), `node tests/bracket-ui.js [seasons ahead] [shots folder]`.
