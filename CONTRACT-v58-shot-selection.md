# v58: computer shot selection and contests

## Contests (match.js `_shotEV`)
- `c = prox * clamp(0.7 + (defH - shooterH) * 1.2 + (skill - 60) / 70, 0.3, 1.45)`.
  `skill` blends the closest defender's I DEF (near the rim) and P DEF (out deep) by shot distance.
- `Match.contestLabel(c)`: <0.06 WIDE OPEN, <0.16 OPEN, <0.28 SLIGHTLY CONTESTED,
  <0.45 CONTESTED, <0.7 HEAVILY CONTESTED, else SMOTHERED.
- The 'release' event carries `look` (label) and `me` (shot EV); ui.js shows it on the play flash.

## Jumpers only when open (everyone the computer runs)
- `_jumperOK(H, e, kind)`: a jumper (d >= 4.2, not posting, not late clock) needs
  `e.c <= _openLim`: threes 0.22, mids 0.32, raised a little by the "contested" tendency.
- `_shoot` wrapper: a computer jumper that fails it calls `_noShot` (drive if lane,
  pass if a good one, size up if a slasher, else pass / reset).
- `_handler`: shoot3 tendency bonus only counts in full when the three is open (c < 0.1);
  wide-open shooters (three >= 75) get a bonus; mid bonus needs c < 0.16.
- `_bestPass`: extra value for an open shooter (three >= 74) on the perimeter.
- `_aiView`: DribbleAI shot value drops when the jumper isn't open.

## Slashers attack
- `_slashOf(H)`: drive tendency + dribble + speed, 0..1.
- `_edgeOn(H, d)`: handle/speed vs the defender's P DEF.
- `_rimGuard(D, hx)`: best interior defender near the rim.
- Drives gain value for slashers and for an edge on the defender; lose it against a rim protector.
- New 'work' option: good handlers with an edge start a size-up spell (`_aiStart`).

## Tendencies (tendencies.js)
- shoot3 = `0.03 + 0.9*thr^1.25 - 0.4*thr*max(0, 0.45*rim + 0.3*quick + 0.25*handle - 0.45) - big penalty`.
  Slashers with a great three keep a high but not maxed tendency (Dash 99 -> 82).

## Numbers (6 exhibitions, Dash's team)
- Three share of FGA 49% -> 43%; contested threes (c > 0.3) 24% -> 8%; rim shots 38% -> 41%.
- Dash: 53 of 73 shots were threes, 11 at the rim -> 46 of 92 threes, 25 at the rim, 21 mid.

## v58.1: read the closeout (Shine: does exhibition have everything?)
- The ball comes out ~0.5 s after the decision. `_cProj(H, e)` projects every defender within 6 m to the release
  (keeps his drift until he reacts, then sprints at the shooter) and `_jumperOK` and the open-three checks use that.
- `_noShot`: a defender flying at the shooter (closing > 2.2 m/s) gets a shot fake and a drive past him
  (he is wrong-footed: biteRec 0.45, slower react). Event 'move' with move 'pumpfake'.
- Late clock is no longer a cliff at 4 s: `_openLim` loosens over the last 8 s (threes +0.2, mids +0.3);
  only the last 1.8 s of the shot clock (2.5 s of the game clock) is a free heave.
- 8 exhibitions, release calls on threes: contested or worse 59% -> 35%; outside the last 4 s of the clock 7%
  contested, none heavily contested or smothered. Points per game 85 -> 67 in 4-min quarters (NBA pace is ~77).

## v58.3: take the open lane (Shine: "the guard barely takes the screen and is already chucking it to the center")
- `_pnrRead`: man caught on the screen + no help in the lane -> drive 95% (caught only 75%, lane only 55% + 30% x slasher).
- `_bestPass`: the roll/pop bonus is off while the handler is past his man with an open lane.
- `_handler`: past his man with an open lane (`openLane`) adds +0.35 (+0.15 x slasher) to the drive and attacks at once.
- `_drive` kick-out: help counts only when it is ahead of him, nearer the rim, in his path and within 1.7 m (2.0 m near the
  rim), and not in the first 0.3 s of the drive.
- 8 exhibitions: pick-and-roll reads ending in a drive 79 -> 99 of ~130; kicks to the screener 47 -> 3; all kick-outs
  144 -> 81; points per game 67 -> 76.
