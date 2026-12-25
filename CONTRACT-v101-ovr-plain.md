# v101: the OVR scale is the plain one again

Shine: "Oh we changed how the ratings are like the ovr, revert it."

v76 stretched the top of the OVR scale (past 84.5 every point of the formula read as 1.5, so a 93 showed as 97). That is
taken back out. There is one scale again:

- `ovrFor(attrs, pos)` is the formula's own number, and it is what `p.ovr` and `p.pot` hold. `ovrBase`, `ovrUp`, `ovrDown`,
  `buildBase`, `potBase` (sim.js), `baseValue`, `projBase` (frontoffice.js) and `ovrOf` (coach.js) are gone. Nothing needs
  to convert a number before using it.
- Your own OVR (`buildOvr`) is the plain build meter again.
- Nobody's ratings changed, in v76 or now. Generation, growth, decline, pay, team strength and usage always ran on the
  plain numbers, so the league plays the same. Checked on six generated leagues over 14 seasons each, against the same
  seeds before the change: mean OVR 70.5 (70.3 before), 90+ players 10.7 (9.1), 85+ 37 (38), top-ten scorers 27.3 ppg (27.8).
- Everything built since v76 stays: the regression age (v87, v88), minutes and rebounds, the award votes, the rest.

## Saves

`st.ovrModel` is 3. A save written while the stretch was on (`ovrModel` 2) holds stretched numbers, so on load, once:
every roster, free agent and added player has his OVR read again from his ratings, his potential is converted back (never
under his OVR), and the bare numbers kept for retired players and the last draft are converted back. A save with no
`ovrModel` never saw the stretch and is only stamped. `tests/ovr-scale.js` covers both, and loading twice.

## Tests

`tests/ovr-scale.js` is rewritten for the above. `tests/dynamite-race.js` and `tests/season-awards.js` have a seed re-picked:
each needs a league with a particular shape (a runaway MVP race; the first team in its conference's top six), and which seed
gives it moves whenever the sim's numbers do.
