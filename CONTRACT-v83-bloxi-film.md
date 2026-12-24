# v83: The BLOXI commercial on Tweeter (Dec 23, 2026)

Shine: "Alright post it on the Bloxi's tweeter."

- **Files**: `video/bloxi-do-your-thing.mp4` (45.6 s, 810x1440, from `media/bloxi-do-your-thing.mp4`) and
  `video/bloxi-poster.jpg` (432x768, frame at 20.9 s).
- **tweeter-src/06-api.js** `openingFilm(st)`: posted by `boxis` once per save (`w.done.boxisFilm`), after 4 games of the first
  season so the three brands don't post at once, and only while Orion Castellanos is on a roster. Saves already past
  that get it on their next sync (career) or next sim night (Commissioner).
- **tweeterui.js** `FILMS.boxis`.
- The ad first said BLOXI; Shine had it changed to BOXIS (logo and voice) later the same night.
- **Test**: `node tests/tweeter-films.js`.
