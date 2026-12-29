# v159: league history, record book, retired numbers, two new awards

Shine (Dec 28): "Add the retired numbers, rewards, record book and also the reference video i saw in another game for history".

- **Data**: `history.js` (`HR.History`) keeps `st.league.book`. It never touches `st.rng` and changes no gameplay. An older save is filled in once, on
  the first open: past titles, careers and trophies. What was never saved (team wins, Finals opponents, single games) counts from that day on.
- **Screens**: `historyui.js` + `history.css`. LEAGUE > HISTORY (SEASONS, TEAMS, COACHES, AWARDS), LEAGUE > RECORDS (CAREER, SEASON, GAME, TEAM), LEAGUE >
  HALL, and a team's own history with its retired numbers.
- **Retired numbers**: one rule for every team, `RETIRE` in `history.js`: 5 seasons and 20 honour points with the team, or 10 seasons and 14 points,
  with at least one honour of the player's own, or a franchise legend. A player already wearing the number keeps it. Nobody new gets it.
- **Awards**: Sixth Man of the Year (box score, came off the bench) and Coach of the Year (`coachVote`: record, wins over what the roster promised, better than last
  year, a little less if the coach won last year; the team must be .500). Award order in `broadcast.ids`: 7 is Sixth Man, 8 is the coach (`'c:' + teamId`). Append only.
- **New stat for the book**: hook it through `histDo`/`histCall` in `sim.js`, so a broken book can never stop a season.

Tests: `node tests/history.js [seasons] [seed]`, `node tests/history-ui.js [seasons ahead] [shots folder]`, `node tests/season-awards.js`.
