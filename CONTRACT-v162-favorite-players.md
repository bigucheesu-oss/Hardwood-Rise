# v162: recruits with favorite players

Shine (Dec 29): "Some highschool recruits have favorite players which are usually one of the goats or a legend he plays like that influences his college choice
based off where they went and it will slightly effect the team they want to be on in the league."

- **Who** (`college.js idols`): about a third of a class. `k.fav = [id, name, his college (-1 none), the team he is known for]`. Picked among players he plays like
  (`compare.js alikes`, his senior year next to their best seasons), weighted by career (the Hall of Fame's points, fewer kids for each year since he retired).
  15 points, the Hall's bar, makes a great, retired or still playing. About 85% pick one, the rest a star of today; with no great like him, most have nobody. In a career it can be you. No league dice.
- **College**: his favorite's school is likelier to offer him and counts more when he decides (`offers`, `appeal`), a little less than family. The commitment news can say so.
- **The league**: his favorite's team, and the one that player is on now, are worth about 3% more to him (`frontoffice.js idolPull`), like the state next door.
- **Shown**: FAVORITE PLAYER on the recruit's and the player's college page, a tag on the player card, CHILDHOOD TEAM news. Somebody who was deleted is not shown (`favOf`).
- **Older saves**: the kids in school get theirs once (`C.fv`). Pros who were already in the league have none.
- Also: a team's cached situation belongs to one league (`ctx`), and a coach's plan uses the same rounded trust it is remembered by (`coach.js trusts`).

Four leagues, seasons 4 to 9: 34% of a class has one, 86% of those a great, and 11% of them go to his school against 2% by chance.

Tests: `node tests/favorites.js [seasons] [leagues]`.
