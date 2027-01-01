# v171: his ratings, when you guard him

Shine: "if someone has a 93 dribble, it should feel like im guarding someone with a 93 dribble, if someone has a 93 three pointer it
should feel like it, and if they have both i should be terrified", and "kingston hit me with a realistic cross over into a drive and i
thought he was gonna go for a layup so i went to the rim and he stopped on a time and pump faked a middie and i over commited on it and
he drove it, its just it should feel like that all the time".

**What was wrong.** Against a person's thumb a 93 handle with a 93 three took a step back three on about nine shots in ten, two
dribbles in, and scored no more often than a man with 60s. The v170 park layer pushed good shooters to the hop and away from the
drive, and the hop never asked whether it would make room.

**No star flags.** Every line below is a rating, for every player, park and real games.

- **The read** (`MP._rd`, `V.g`): how this man has been guarding him: `press` (up in him), `sag` (off him), `win` (getting beaten),
  `jumpy` (going for the fake). `HR.DribbleAI` decides with it: up in him a real handle goes by; off him a shooter shoots, or now and
  then works first (`B.work`); a step back has to be an answer to something (`why`).
- **The dime** (`MP._dime`, `H.dime`): on his way in with his man running for the rim, a scorer (Mid, Dribble) stops short, then
  rises, fakes or goes back to work.
- **The fake against you** (`_act` wrap): go up or come flying and he goes by you (`_goBy`). Stay down and he shoots if you gave him
  room. He remembers which.
- **First step**: a computer player's drive now has the push yours always had, sized by Dribble. Step back room is Dribble too.
- **Your feet** (`_feetLate`): the help your stick gets on the ball comes up to half a second late, Dribble against your P DEF.
- **The make** (`_shotEV` wrap): a wide open layup goes in (about 85% for a poor finisher, 97% and up for a good one), for you too. From 78 up,
  computer shooters' open jumpers climb on a curve (93 three: about 56% open off the dribble). Your own jumpers are untouched (v86).
- Beaten his man with nobody else there: he lays it up, no more runners from his spot.

Points per possession against the test thumb: 60s 0.40, 75s 0.57, 85s 0.69, 93s 0.76. League shooting in full 5 on 5 games is where it was.

Test: `node tests/guard-a-star.js [seed] [seasons ahead]`.
