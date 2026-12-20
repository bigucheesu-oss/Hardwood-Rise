# v59: finishing at the rim (Shine: "the dunk animations are lame and one dimensional, add posterizations and add
# underhand layups away from where the defender is on their hip")

## Poses (sprites.js, front rig, 4 frames like the shot: gather, rise, release, follow; euro 6)
dunk2 (two-hand), tomahawk, windmill, dunkrev (reverse jam), poster (knee up, thrown down on him),
scoop (underhand), revlay (reverse layup), euro (two steps, then the finish). scoop/revlay/euro are drawn finishing
screen-right and are in scene.js DRV_FLIP: the engine sets act.pdir to the side away from the defender.
WIDE/TALL entries give them room. Kept: dunk (one hand), dunkweak, layup.

## Engine (match.js, v59 section)
- `_finRead(p)`: nearest defender within 3.2 m against his line to the rim: rim / front / hip / behind / open,
  plus `away` (unit vector away from the defender's side).
- `_pickFin(p, kind, user)`: dunks: defender in front/at the rim within 1.8 m -> poster chance from dunk rating,
  strength, height vs his block (dunk >= 72), else two hands; open -> windmill (dunk >= 86), reverse (>= 82),
  tomahawk, one or two hands, more show on the break. Layups: defender in front/at rim -> reverse, euro (computer only,
  needs room), scoop; on the hip -> scoop or layup; open -> mostly layup, some finger rolls.
- `_shoot` wrapper sets act.fin, act.pose, act.away/pdir, act.posterOn, euro pre-phase (0.32 s: a step at him, a long
  step away), reverse layup target past the rim on the away side.
- `_shotEV` wrapper: scoop/reverse/euro cut contest and block proximity by 20-42% (layup rating); poster: contest x0.3,
  no block, base >= 0.84; two-hand jam contest x0.85; windmill / reverse jam base -0.03.
- `_releaseShot` wrapper: a made poster knocks the defender down (ankle act, kind fall, 2.2 s), event 'poster',
  feed line, MyCareer grade +1.8 / -1.2.
- release event and shot carry `fin`; score event carries `fin` and `poster` (defender name).

## UI / scene
Play call names the finish (TOMAHAWK, EURO STEP, UNDERHAND SCOOP, ...); POSTERIZED! big text, "POSTERIZED +2 ·
X ON Y"; the poster shakes the camera harder, rattles the rim and sets the crowd off.

## Numbers (8 exhibitions): rim tries 237 -> ~295 (v58.3 lanes), mix: scoop 66, layup 48, two-hand 47, weak dunk 37,
reverse layup 34, one-hand 18, euro 13, tomahawk 13, poster 12 (92% made), reverse jam 5, windmill 2.
