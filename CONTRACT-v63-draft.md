# v63 (Shine): future drafts, two rounds, potential, GMs who draft for their team

Every offseason the league drafts 2 rounds, 60 picks (frontoffice.js `draft`). Round 1 keeps the existing order
(worst record first, traded picks, apron penalties). Round 2 is the plain standings order; every team keeps its own
second-round pick. All rules work on ratings and roster situations only, never on names, so they hold for the generated
players of every future season.

## Potential (sim.js)
- A prospect carries `p.pot`, the ceiling the scouts project (shown as POT), and `p.potX`, a hidden -4..+4 for how much
  of it he really has.
- He is generated as the player he can become (`p.peak`, the ratings at his POT, shaped like any generated player of
  that level) and drafted as a scaled-down version of it, so a POT is always reachable by his body.
- Each summer until 27 he closes part of the gap to POT + potX (28% at 20, rising to 55% at 27, small noise):
  a 19-year-old 92 is a ~90 player by 24-26. From 28 on he ages like everyone else; `p.peak` is dropped.
- Players without `pot` (the league at career start, fringe signings) keep the old development.

## Draft classes
- 74 prospects (60 picks + 14 who go undrafted). Number of franchise talents (POT 90+): 0 (7%), 1 (43%), 2 (36%),
  3 (14%). A star's frame gets up to 10 tries to carry his ceiling; when it cannot, his POT is what it can reach, so a
  class ends with none about 1 year in 10.
- Everyone else: POT falls from ~87 at the top of the class to ~56 at the bottom (+-2 noise). Age 19-22; younger
  prospects are further from their ceiling (OVR = POT - ~18 at 19, ~8.5 at 22).
- A consensus big board ranks the class (`r.board`), for the "steal" / "reach" labels.

## How a GM picks (`draftValue`)
- Talent (OVR points): today's OVR next to his scouts' read of POT (noise grows with Risk), weight on POT 0.3-0.7 by
  Risk (contenders lean on OVR, rebuilders on POT), plus a star premium that grows steeply past POT 85
  (a real shot at a 90+ player is the prize of a draft). Cautious GMs mark down raw prospects far from their ceiling.
- Need (`posNeeds`) at the prospect's position, against the team's 5th-best player: a hole is worth up to +3.5
  (+1 more with nobody there), a solid starter -0.5..-1.5, three deep -0.5. An elite starter locked in (OVR 85+,
  30 or younger, signed 2+ more seasons) is -3 - 0.8 per point over 85 (a 90 PG: about -10 with the rest).
  Young players with a POT count toward a position at the midpoint of OVR and POT. Contenders x1.15, rebuilders x0.85.
- Net effect: a need beats a slightly better player at another spot (a few points), a clear star beats a need, and a
  team with an elite starter signed long-term passes on that position unless the prospect is generational.
- Flags kept from v24: raw / controversial / polished, judged by Risk.

## Contracts
- Round 1: rookie scale, 4 years (unchanged). Round 2: rookie scale for the pick (the $1.8M floor), 2 years, not
  guaranteed (`ct.ng`): no dead money when cut, and only light protection in a roster crunch (more for a higher POT).
- Up to 8 undrafted prospects (OVR 58+ or POT 72+) go to the free-agent pool.

## UI
- Offseason, THE DRAFT · 2 ROUNDS: picks 1-5, every POT 90+ prospect and your team's picks, with OVR, POT and why
  (franchise talent / filled a need / steal or reach vs the board / raw / controversial / ready now), and an
  ALL 60 PICKS list. News: a DRAFT CLASS preview naming the franchise talents, and every 90+ pick.

## Tested (Node, 15 simulated seasons x 3 seeds, generated future rosters)
- Franchise talents per class 0-3 (mean ~1.5, none in ~1 class of 10); 90+ POT prospects peak at about their POT.
- League stays stable: 90+ OVR players 3-13 (8 at start), 85+ 24-39 (28), top-15 cut 87-89 (87).
- Scenario checks (cautious / balanced / gambler GMs): superstar PG over a good SF at a need; a slightly worse SF at a
  need over the PG; a clearly better PG over the SF; with a 90 OVR PG locked in, a SF or C over an 89-90 POT PG, but a
  96 POT PG still goes; gamblers take the raw 64/88 C, cautious GMs the polished 77/83.
