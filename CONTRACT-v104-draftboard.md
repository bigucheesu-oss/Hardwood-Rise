# v104: the draft board all year, players before recruits, generational players

- `C.mock` (60 ids) is filled on the first night of a season (`opening`) and never empty after that: `ensure` fills it for a save that
  has none. It is redrawn every 3 college games. `C.mk0` is the board before it, only for the arrows. Every name opens a profile.
  The hub's LEAGUE and TODAY tabs and the commissioner's HOME link straight to it (`collegeui.js` `boardBtn`).
- The college home page shows who is in college now first (draft prospects, player of the year race, all players). High school
  seniors come last, three of them, labelled with the season they join. PLAYERS lists college players by year and position.
- Headlines are led by stars of the night, the board and results. Commitments are news only for the best recruits or an upset choice.

## Generational players
- `makeClass` gives a new high school class one with odds `GEN_ODDS` (0.12), never while another is still in school, never in the
  older classes a new world starts with. Saved on the kid as `k.gen` (append only in `FLD`): 1 on, 2 when the hype has cooled.
- About four in five have a ceiling at the very top of the league. The rest are only very good, and nobody in the game knows which.
  `k.T` is still fixed at birth and still shown nowhere.
- He is a normal player to every other system: injuries, a bad year, a school that does not fit, staying in school. If his
  reputation falls under 4.1 stars the tag comes off (HYPE COOLS). `p.col.gen` keeps the tag on his pro card.
- No rule names a player, team or school.

## Tests
`tests/college.js` (board from night one, one at a time, how often), `tests/college-ui.js` (board, players page, generational card).

## v105: game length
A college game is `GAME_MIN` 40 minutes (two 20-minute halves), overtime `OT_MIN` 5. `boxMins` hands out whole minutes that add up to
exactly 200 a team, plus 25 for each overtime. About 68 possessions a team. The screens read the length from `Co.GAME_MIN`.
