# v166: tap a title for the roster that won it

Shine (Dec 31): "On the team profiles where it shows their championship with like s2 s7 make it so you can click that and it shows you their roster from that year".

- `historyCard` in `ui.js` (a team's card, and TEAM > HISTORY): every title year is a button (`hros`, the v160 past roster card). All titles show, no cut at 12.
- The data is v160's `book.r`. A title won before v160 lists the players whose career rows are still on file, without ratings. Never make a rating up.

Tests: `node tests/title-rosters.js [seasons ahead] [shots folder]`.
