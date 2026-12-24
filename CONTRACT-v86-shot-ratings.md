# v86 Shooting ratings decide how hard the green is to hit

Shine: "The game isn't very hard, I have a 57 three and I easily hit all my threes in the corner three practice. Why
would I work on it if an 80 is as easy as a 50". Then: "making the green harder to hit, not just making more greens miss".

What was wrong: any open green went in 95 times in 100 whoever shot it, and the rating only widened the green a little
(0.086 of the meter at a 57, 0.137 at an 80). A steady thumb made 90% of open threes at a 57 and 93% at an 80.

## The rule (every jumper and every free throw you shoot, any player, any season)
A green is still a green (95% open, 97% at the line). The rating for the shot you are taking decides how hard it is to get:
Three behind the line, Mid inside it, Inside on hooks and post shots (post fades 70/30 with Mid), the 60/40 Mid and Inside
blend in close, FT at the line (`Match#_jumperRating`, the same choice v57 made).

1. **Green size** `Match.greenSize(r) = 0.04 + 0.15 * ((r - 45) / 54) ^ 1.45`, clamped 0.04 .. 0.19 of the meter.
   45: 0.040, 57: 0.057, 70: 0.089, 80: 0.120, 90: 0.155, 99: 0.190. Contest, fades, momentum, deep range and fire scale
   it exactly as in v57. Layups and dunks keep the v57 sizes.
2. **A repeatable release** `Match.formWobble(r) = (90 - r) / 33 * 0.079`, clamped 0 .. 0.12: one standard deviation of
   how much quicker or slower this shot comes up than his usual, as a share of the release time. 90 and up: none, the
   rhythm is the same every time and can be learned. 80: about 12 ms either way, 70: 25 ms, 57: 41 ms, 45: 56 ms.
   - Jumpers: `_shoot` sets `act.gT = 0.24 * k`, `act.relT = 0.52 * k`, `act.pace = k` for a shot the user is shooting
     (`k` from `_formPace`, bounded at 2.2 deviations). The motion and the meter both run on `relT`, so the meter is honest.
   - Free throws: the page asks `Match#ftPace()` when the meter opens and fills at `0.95 / pace`.
   - Only shots under your thumb (`act.user`). Computer shooters, simmed quarters and auto-play are untouched and draw
     no extra random numbers.
3. **Page** (`greenTiming`): the engine moves in sixtieths, so a green thinner than one step of the meter is read as one
   step wide (`m.step`). There is always a moment that hits it, on any screen.
4. **Practice card**: shooting drills (Three, Mid, FT) say what your rating means before you start (`view().note`).

## Measured (tests/shot-ratings.js, a thumb that lets go within about 20 ms of where it means to)
- Practice gym, corner threes: 45: 35%, 57: 47%, 70: 69%, 80: 89%, 92: 96% (before: 57: 90%, 80: 93%).
  Around the arc and mid-range spots follow the same line. Free throws: 45: 61%, 57: 71%, 70: 85%, 80: 96%, 92: 98%.
- The league's own generated men six seasons on, at their own ratings: Three under 64: 46%, 64 to 77: 70%, 78 and up: 91%.
- Whole five-on-five games, open and contested jumpers together: rated 55: 34% (was 57%), 70: 52% (was 63%), 85: 61% (was 69%).
- The test fails if a 57 can be timed past 60% in the gym, if any step up the scale stops paying, or if a computer
  shooter ever gets a wobble.

## v86.1 (Shine, after playing it: "It's still a bit too easy")
Same approach, tighter below the 90s. The numbers above are v86; these replace them.
- **Green size** `0.03 + 0.16 * ((r - 45) / 54) ^ 1.9`, clamped 0.03 .. 0.19.
  45: 0.030, 57: 0.039, 70: 0.067, 80: 0.100, 90: 0.143, 95: 0.168, 99: 0.190.
- **Wobble** `(93 - r) * 0.003`, clamped 0 .. 0.13 of the usual 0.52 s. 93 and up: none. 90: 5 ms, 80: 20 ms, 70: 36 ms,
  57: 56 ms, 50 and under: 67 ms. Bounded at 2 deviations.
- **The wobble is in the rise.** The gather is always 0.24 s (`act.gT`); the rise is 0.28 s give or take the wobble, never
  under 0.14 s (`act.relT`, `act.pace = relT / 0.52`). The meter is the engine's now for jumpers: `Match#meterAt()` is how
  far to the release (1 = the middle of the green), `Match#meterRate()` how fast it is filling. It fills at the usual pace
  through the gather and changes pace as he leaves the floor, so the first half of the meter doesn't give the release away.
  Free throws: the fill is the usual pace up to 0.42 of the meter and `ftPace()` above that.
- **Outside the green costs something** (`_releaseShot`, jumpers under your thumb only). It was his plain shot or a touch
  better (x1.0 to x1.08 just outside, x0.55 to x0.83 further out), so missing the green cost nothing and a 57 could not
  fall under his plain 35%. Now x0.72 to x0.96 just outside and x0.4 to x0.68 further out. A shot nobody was holding
  (`act.plain`, the queued catch and shoot let go before the catch) is still his plain shot. Free throws outside the
  green: x0.83 to x0.98 just outside (was x1), x0.6 to x0.82 further out. Finishes keep the old scale.

Measured (same thumb; "watching" is a thumb that reads a slow rise off the meter):
- Corner threes: 45: 26%, 57: 38%, 70: 53%, 80: 81%, 92: 94%. Watching: 57: 42%, 70: 58%. Arc and mid-range the same line.
- Free throws: 45: 59%, 57: 69%, 70: 85%, 80: 96%, 92: 98%.
- Generated men six seasons on, at their own Three: under 64: 33%, 64 to 77: 54%, 78 and up: 84%.
- Whole games, open and contested jumpers together: rated 55: 28%, 70: 37%, 85: 63%.
- The test now also fails if a 57 can be timed past 50% in the gym (58% watching the meter).

## v86.2 (Shine: "middies are way harder to make than threes even though they're both 57, swap them ... it's a perfect difficulty for a 57 three")
The engine treated a mid-range jumper and a three alike at the same rating, so nothing made the closer shot the easier
one. Range counts now (`Match#_jumperForm` -> [rating, x green size, x wobble]):
- Behind the arc: green x0.8, wobble x1.15. The three is the hardest jumper to green.
- Inside the arc on the Mid rating (and the Mid and Inside blend in close): green x1.5, wobble x0.75.
- Post shots and hooks (Inside scoring) and free throws: unchanged.
- The practice card words Mid and Three to match.

Measured, same thumb (these replace the v86.1 jumper numbers):
- Gym threes (corner and arc): 45: 26%, 57: 32%, 70: 46%, 80: 72%, 92: 90%.
- Gym mid-range: 45: 34%, 57: 51%, 70: 73%, 80: 92%, 92: 93%.
- Generated men six seasons on, at their own Three: under 64: 30%, 64 to 77: 48%, 78 and up: 78%.
- Whole games: rated 55 threes 27%, mid-range 41%; rated 70 threes 34%, mid-range 63%; rated 85 threes 56%, mid-range 72%.
- The test fails if mid-range isn't the easier jumper at every rating it checks.
