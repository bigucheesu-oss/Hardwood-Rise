# v161: front offices that mind the aprons, tank, and pay for what players want

Shine (Dec 29): "gms should be conscious of of the aprons and really only go over it when they believe they have a shot at the championship [...] make it so teams
can tank if theres a really good player on the draft especially if they need it or if there generational but they also keep in mind the bottom two team rules. GMs also
become more conscious of the salary cap if there contending team is getting old [...] compassionate players are more likely to take paycuts if they believe they can win
[...] players contracts should be based off of how many minutes they want, how bad they want to play for a contendor, if they like to stay close to home or party, and
obviously how much they want to get paid."

The lines stay where Shine set them: cap $200M, aprons $205M and $220M. Everything reads ratings, records, ages and traits. Nothing names a team or a player.

- **Payroll line** (`budgetOf`): no title shot, no higher than the first apron. With one (`shotOf`), up to the second and past it, less for every season in a row
  the owner has paid the big bill (`billOf`). An aging core (`fade`, 30 to 34) lowers it, shortens deals and turns the plan to rebuilding. A team over a line that
  costs it a pick, without a shot, sells salary (`ducks`). Trades can't take a payroll past the GM's line.
- **Steady pay** (`level`, `topPay`): pay used to drift from $186M to $283M a club in 12 seasons, which put nearly everybody over. Stars keep star prices.
- **Tanking** (`tankWill`, `tankNight`, `tankSits`): from mid-season, looked at every fifth night. The prize (generational most), the need at his position, how far
  back the team is, and the GM (Business and Risk for, Ego against). Never without its own pick, never when banned from the top five or over the second apron, never your own
  team. Six at most. Veterans sit some nights (`sitters`, `Sim.playing`). The **three** worst records get 2 balls instead of 3, so a team that falls that far plays everybody.
- **What a player wants** (`wants.js`): money, minutes, winning, home, city, 0 to 1 each, from his traits and age, or from what he wanted as a recruit. Offers are
  weighed by it. Pay cuts: Compassion above 50 and a real shot, 24% at most, shrinking with every ring. Stars who are the second man want their own team.
- **Shown**: WANTS tags and "TOOK x% LESS TO WIN" on the player card, TANK in the lottery odds, TANK WATCH and PAY CUT news.

Eight leagues of 12 seasons, before and after: different champions 4.4 to 6.0, longest title streak 5.4 to 3.8 on average (9 to 6 at most), teams over $205M late in a save
about 25 to about 5.

Tests: `node tests/front-office.js [seasons] [leagues]`.
