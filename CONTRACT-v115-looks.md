# v115: haircuts, facial hair, gear, head shapes, and players who age

Shine: "work on different haircuts, facial hair, and accessories, clean up the ones we already have, make slightly variating head
shapes ... make players change their look up a bit throughout the years and look older as they regress".

All of it is a rule for everybody (real, generated, college, coaches, GMs). Looks never touch a rating or a game.

## looks.js (`HR.Looks`, browser and node)
- It decides, sprites.js draws. It never uses the league's RNG: every choice is a hash of the player's id, name and age, so the same
  seed still gives the same league (`tests/looks.js` runs the league with and without the file and compares).
- `deal(p)` a face for whoever has none (new players, old saves on load through `ensure`), `year(p)` one summer older, `aged(p)` only what
  shows of his age, `staff`/`staffYear` coaches and GMs, `mine(p)` you: only your age shows by itself.
- Fields on `look`, all optional: `head` 0-5, `nose` 0-3, `fh` facial hair (`beard` stays in step with it), `hbs`/`hbT` headband style and
  team color, `tat` 0-4, `gear` ('sl1w wr3k': kind, side, color), `age` 0-4, `grey` 0-3, `line` 0-2 (hairline), `dye`/`hc0` (his own
  color under a dye), `own` (set by the commissioner: only age moves from then on), `yr` (coach years).
- A summer: each player has his own restlessness (12% to 50% for a new cut or beard), 24% for gear, 12% for the headband.
- Age: lines, a receding hairline, thinning and grey come from his years AND how far he is past his regression age (`declAt`), so a man
  who lasts looks younger than one the same age who is fading.

## Drawing (sprites.js)
- 24 cuts in `HAIRG`, front, side and back from the same grid; 12 kinds of facial hair in `BEARDS`; six heads in `HEADS`/`SHEADS`.
- Gear: arm sleeve, elbow pad, wristbands, finger tape, leg sleeve, knee pad, high socks, goggles; it goes through every pose.
- A new pose needs nothing: head, arms and legs carry it. A new cut is a new `HAIRG` entry plus its name in `CUTS`/`NAMES`.

## Where you pick it (ui.js)
- Creator: hair, facial hair, head shape, nose, tattoos, game gear. PLAYER > PROFILE: BARBER & GEAR, any time.
- Commissioner > EDIT PLAYER > APPEARANCE has all of it.

## Test
`node tests/looks.js [seasons]`
