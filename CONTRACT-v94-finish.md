# v94: finishing on the move

Shine: "it should match, go from the drive to him in momentum taking the two steps and a medium scooping the ball into the basket or even off the glass ... you can really tell a layup from a dunk so a dunk should be realistic higher than a layup." And: "Maybe a slight ring hang after dunking."

**Before:** every finish started 2 m out, braked from 5.6 to 1.9 m/s in a squat, and went up 0.85 m (a dunk 1.03 m), drawn as four fixed pictures.

## Engine (`match.js`, the v94 block at the end)
- `p.g94` (`_gath`): on a drive at the rim, about two steps before the jump, the ball comes up into his hands and he takes his last steps on the legs of the drive (`_steps` picks the foot, and so the hand, that comes out right from the step he is on). Drawn only: whether he shoots, dumps it off or pulls up is still decided in `_drive` / `_userDrive`, now 0.35 m earlier (2.65 / 2.35 m) because the gather is no longer part of the shot. The computer's euro step is chosen here.
- `act.v94` owns a layup or a dunk from `_shoot` to the landing (`_act`, `_move`): `st` 0 on the floor, 1 going up, 2 after the release, 3 on the rim, 4 landing. He keeps his speed; in the air nothing pushes him. `act.gT` / `act.relT` are kept up to date, so the meter works as before.
- Height is what the finish needs (`_finJump`): a layup 0.34 to 0.6 m, let go under the rim; a dunk whatever gets that man's hand over the rim (at least 0.72 m, about 1.05). `tall(p)` is how high his hand reaches as he is drawn.
- `_finOut`: where the ball leaves the hand, off the glass from the side (`shot.glass`) or over the front of the rim from straight on (`shot.ex/ez`), and the hang after a made dunk (`HANG`, 0.3 to 0.8 s; a man who barely gets there doesn't hang). Event `hang { team, T, who }`: the scene bends the rim.
- A whistle or a made basket no longer pulls him out of the air (`_stopAll`, `_inbound`).
- Post hooks go up lower (`vy` 4.1) and are drawn by the same code.
- Blocks at the rim .21 -> .185, because the hands now meet at the same time.

## Drawing
- `HR.Sprites.finish(look, kit, q, view)`; `q` = `p.fq` = `{ k, st, ph, s, r, hand, two, lean }`. The arms of each finish are one line in `FIN` (forward, up, out, over time). Add a finish there and give it a name in `_pickFin`.
- `Actor.finTex` picks the view; in the air it keeps the one he took off in (a reverse dunk turns).

## Check
`node tests/finish.js [summers ahead] [games]`
