# v125: the chants, one whole line each

Shine picked sample D: the line is one recording ("let's go Sundogs let's go", clap clap), never single words put together, and it has to
sound like thousands of men, women and kids.

- One file per chant: `sfx/chant_<team>.mp3` (30 teams), `chant_go` (a team nobody recorded), `chant_de` ("defense", two claps),
  `chant_mvp`, `chant_charge` (after the organ). The words, the claps and the hall's ring are all in the file.
- `ROUND` in `courtsound.js`: how long one round of each lasts. The next round starts that much later, over the ring of the last one.
- A new team needs a file and a line in `ROUND`. Without one the crowd sings `chant_go`.
- When they chant, and what stops them, is as in v124. `crowd.mp3` no longer has words or claps in it; `V` goes up with the files.
- Building one: `sfx-src/chants.py` in the project files, from one clean take of the whole line and its word times. It stacks the take at
  different pitches and throat sizes, a little apart in time, adds the hall and recorded claps, and prints `ROUND`.

Test: `node tests/court-sound.js [seed] [summers ahead] [games]`.
