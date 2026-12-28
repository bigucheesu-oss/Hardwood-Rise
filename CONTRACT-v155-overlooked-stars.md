# v155: stars nobody saw coming

Shine (Dec 28): "All of these superstars and hof are number 1 out of hs and drafted top three, i want Jokic and Shai type players that are overlooked but have good
potential or could potentially have good potential."

Before (8 leagues, 160 seasons): of the drafted players who became stars (88+), 82% were top-10 recruits, 51% top-three picks, 11% went 15th or later. MVPs: 96% and 78%.

- **Overlooked at birth** (`college.js` `hidden`, `k.lt`, added at the end of `FLD`): about half the kids with a star's ceiling (84+) are far behind it at 17. `lt` 2 is years away and
  grows slowly in school (ranked anywhere from 30th to unranked, drafted late or not at all), `lt` 1 is a year or two behind. Recruiting services and scouts do not see it (`seenT`).
  `k.T` is still fixed at birth. Nothing on screen may say who they are. Never the generational player.
- **The leap** (`sim.js` `leap`): about one drafted player in fourteen, after one of his first five seasons, turns out to have a much higher ceiling (+5 to +20, small ones more often).
  Read from the player (no dice), a little more often for hard workers, smart players and athletes. `p.lp` = [season, POT before, POT after], and `p.col.lp` for his page.
  Never at a projection of 86 or better, past 26, or against a potential the commissioner set by hand (`p.potSet`).
- **Same number of stars**: `classPots` hands out fewer franchise ceilings to make room.
- **On screen**: opening-night news THE LEAP and NOBODY SAW IT COMING (instead of RISING STAR), and a line in HIS PATH.
- New leagues: about a third of the stars they start with were not top recruits or high picks either. Pasts and picks already written in a save do not change.

After (16 leagues, 288 seasons): 52% top-10 recruits, 35% top-three picks, 32% went 15th or later. 90+ players 15.1 a season (15.8 before), the average pro 72.3 (72.4).
Test: `node tests/overlooked.js [seasons] [leagues]`.
