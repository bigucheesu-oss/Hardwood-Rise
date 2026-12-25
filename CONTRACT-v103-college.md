# v103: the college league

Every drafted player now comes from a league that is played: 64 schools, 832 players, about 240 high school seniors a year.
The old generated draft classes are gone. `collegedata.js` (the map), `college.js` (the league), `collegestory.js` (words and
views, no DOM), `collegeui.js` (the screens). State lives in `st.col`; a pro's past lives in `p.col`.

## Rules for later changes
- `collegedata.js` lists (schools, high schools, states, abroad) are saved by position. **Append only.**
- College dice are `st.col.rng`. The college league never draws from `st.rng`, so the pro league is the same with or without it.
- `k.T` (true ceiling) is set once, when a player enters the high school pool. Nothing may change it. It becomes `p.pot` on draft night.
  Screens, news, the lottery, the mock draft and Tweeter never show it, or an OVR, for anyone still in school.
- `k.h` is the high school rating (half stars x2), permanent. `k.r` is the college reputation (0 to 5), `k.s2` what is shown.
- Every number is a general rule from attributes, body, results and school. Nothing names a player or a school.
- `st.col` saves through its own `toJSON` (players packed as arrays) and unpacks on first use. A reloaded save plays on identically.

## The year
38 steps, tied to how far the pro regular season is: 30 games, 3 nights of conference tournaments, 5 rounds of a 32-team national
tournament (8 conference champions and the 24 best others, seeded 1 to 8 in four regions). Then awards, declarations and the portal
(`closed`), the pro draft (`Co.drafted`), the summer (transfers choose, seniors sign, coaches move, prestige and money drift, numbers
are retired) and `Co.newYear`.

## Stars
`form()` turns a season into stars: game score (production, efficiency, turnovers), defence, level of competition, team wins, steadiness,
games against ranked teams, class. Reputation moves toward it seven times a season, about half way in a year. tests/college.js holds
Shine's four examples and the Prospect A over Prospect B example.

## The pros
- Scouts see `pc`, a perceived ceiling: ability for his age, body, athleticism, what he did and against whom, the name he arrived with,
  and each scout's own error. Teams add need and one of six GM philosophies (`PHIL`, shown on the GM card as DRAFTS FOR).
- Declarations weigh projection, money, titles, loyalty, confidence and personality. Projected top picks sometimes stay, up to four years.
- Everyone undrafted goes to the pro free-agent pool.
- Existing pros got a past (`Co.past`) once, on the first run: hometown, high school, schools, seasons, honours. Ratings, contracts and
  careers are untouched. 15 years of champions and awards were filled in from those pasts.

## Measured (commissioner sims)
- 24 seasons, old and new side by side: average OVR 72.2 and 72.0, 85 or better 38 and 38 to 41, 90 or better 14 and 12 to 15.
- 20 college seasons: 18 high-major and 2 mid-major champions, 17 of 80 Final Four teams from outside the high-majors, 24 of 193
  five-star recruits to mid or low-majors, about 100 transfers a year, a projected No. 1 pick stayed in 3 of 23 cases.
- A season takes about 0.4 s longer to simulate in Node, a summer about 0.3 s. A 24-season save grew from 1.85 to 2.9 MB.

## Tests
`node tests/college.js [seed] [seasons]`, `NODE_PATH=$(npm root -g) node tests/college-ui.js [shots]`.
`tests/season-awards.js` and `tests/tweeter-films.js` already failed on v102 in the same way.
