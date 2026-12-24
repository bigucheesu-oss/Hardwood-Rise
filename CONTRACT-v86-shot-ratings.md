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
