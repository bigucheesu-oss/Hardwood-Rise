# v160: a past season's teams, rosters and draft class

Shine (Dec 29): "On history when you click on a season let you see the draft class or that year [...] and also every team with there recorda from top to low
and when you click on it, it shows you their roster and the overall the players were on that team, deleted players not showing up".

- **Season card** (LEAGUE > HISTORY, tap a season): AWARDS, STANDINGS (all 30, best record first), DRAFT (the VIEW DRAFT list itself, `CollegeUI.classOf`, minus the picks the save has no record of). Tap a team
  for its roster that season.
- **Data**: `book.r[season][team id] = [id, ovr, id, ovr...]`, written by `snap` when a season ends. About 4 KB a season. Each time, ids the save no longer
  knows (not in the league, overseas, retired records or the college archive) are dropped, so deleted players never show.
- **Older seasons** were never kept. They show the records something else remembers (your team, the Finals teams) and the players whose career rows are
  still on file, without ratings. Never make a rating up.

Tests: `node tests/history.js [seasons] [seed]`, `node tests/history-ui.js [seasons ahead] [shots folder]`.
