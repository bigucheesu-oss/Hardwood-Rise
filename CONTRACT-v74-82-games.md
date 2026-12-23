# v74: the 82-game season (Shine: "Make the season 82 games")

**Schedule** (sim.js `buildSchedule`): other conference 2 games each, own conference 3 or 4, 41 home / 41 away, rematches spread out,
home and road runs kept to about 3. Counts even themselves out to `REG_GAMES`, so it works for any set of teams.
Career and Commissioner share it. The break (half), trade deadline and awards minimum are fractions of `st.schedule.length`.

**Never use `REG_GAMES` for a save's season.** Use `Sim.regGames(st)`: a season that began before v74 may still be 24 games.

**Balance rule** (`Sim.seasonPace(st)` = 24 / games in the season, 1 in the playoffs and summer): everything that builds up per game or
per off day was tuned on 24 games, so per-game steps are multiplied by it and a year is worth what it was.
Any new per-game or per-off-day effect must use it too.
- fans, haters, fame, composure (sim.js), coach / GM trust (`relAdj(..., k)`), league players' trust `p.cr`
- bonuses and merch (money.js); salary and sponsor pay use `Sim.payShare(st)`
- sponsors: `E.gi` advances by the pace and after-game chances are scaled (endorse.js), so gaps are in old-season units
- off-day activities (`Days.apply`, `full` = don't scale) and how often the agent calls; Tweeter post effects
- XP: levels cost 82/24 as much and `xpAmt` keeps the numbers shown per game the same. `p.xpM` marks a converted save.
- Dating is by the day and is not scaled.

**Old saves** (`stretchSeason` on load): before the All-Star break the season grows to 82, keeping games played and the next game;
`st.sched0` {s, k, n} remembers the old rate for pay and Tweeter dates. Past the break it finishes at 24 and the next one is 82.

Dynamite: league desk checkpoints and season-timed segments use shares of the season (`seasonAt`, `deskStep`).
