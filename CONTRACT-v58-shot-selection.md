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
