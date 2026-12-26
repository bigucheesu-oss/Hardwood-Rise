# v111: college players get better during the season, and the draft board goes by what scouts can see

- **Growth**: same size as before (about +1.4 a year on average), handed out in 12 parts after every third round (`develop`), nothing left for the summer. `C.gd` is the share of the year already given, `k.gw` the part point in progress, `k.o0` his level on opening night. A save from the middle of an older season gets the rest of that year in the summer, once. Never past his hidden ceiling. Pros still grow in the summer.
- **Snapshots**: `k.sp` keeps the running totals after rounds 10 and 20, so the season can be read in parts.
- **Board** (`scout`): production, his name out of high school (full weight while he plays as expected, fading when he falls short), what the film shows, body, age, improvement (`trend`: since his first ten games, since last season against the normal step up, against what was expected). IQ hardly moves it. Nobody is ranked ahead of a generational prospect while the scouts still call him that.
- **Expectation** (`carry`): a top-60 recruit's freshman points, rebounds and assists from his high school line, rank and league level, fitted on simulated classes (no bias by rank within about half a point).
- **Profile**: HIS PROGRESS (high school, what scouts expected, games 1-10, 11-20, 21 on, this season). The draft report leads with expectation and improvement. No OVR or potential numbers.
- **Tests**: `tests/college.js` (growth in season, no summer jump, IQ close to invisible, expected season against poor season, old mid-season save), `tests/college-ui.js` (HIS PROGRESS).
- FLD in college.js is append only: added `gw`, `o0`, `sp`.
