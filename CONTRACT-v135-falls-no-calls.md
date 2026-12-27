# v135: falls, no-calls, stances, the post, stepbacks, steals

Shine: "the animation of a foul after a dunk looks pretty stiff when they fall, also make it so fouls can happen as normal but theres a chance
the ref wont call it so theyll get up quicker and out their arms out as they get back on defence looking at the ref confused and annoyed before
shaking their head or a upset clap". And "yeah do all that" to the rest of the list.

**Falls** (`HR.Sprites.tumble(look, kit, q, view, fl)`, tables `FALL.side` and `FALL.seat`). One movement from the bump until he is on his feet,
on the same body as the jumpshot, tipped over about his hips. `u = st + r` runs through every part, so there are no held drawings. `fl` is the
side of the picture he goes down on: it is drawn that way round, nothing is mirrored by the scene. The engine's part (v126) is unchanged.

**No call** (`_noCall`, `K.nc`). Fouls are called exactly as often as before. On top of that there is contact at the rim that nobody blows for,
about one bump in five, a little more late in the fourth. The shot is what it was, the game goes on, he is up in about 1.3 s (2.2 s when it is
called), and `_beef` has him run back with his arms out, his eyes on the nearest ref, until he has caught up with the play; then he shakes his
head or claps. Not when his own team still has the ball. Nobody passes to a man on the floor, and he can't get a rebound there.
Event `nocall`. One rule for everybody.

**Standing and the rest** (`STAND_K` and the last `_anim` in match.js): `sidle sready shelp sguard screen` go round and round (12 pictures a
second, made a few a frame at most), `backin bump dropst` in the post, `stepb`, `swipe`. Only drawing.

Tests: `tests/moves.js`, `tests/foul-falls.js`. `tests/loose-ball.js` no longer counts a swatted shot run down as a board off the rim.
