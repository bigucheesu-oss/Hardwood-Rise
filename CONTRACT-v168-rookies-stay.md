# v168 Drafted players stay in the league

Shine (Dec 31): "Players are like retiring as soon as they get drafted".

Why: after free agency a team over 15 men cut whoever brings the least over the next three seasons, which was often the kid it had just drafted (about one
pick in six, some lottery picks). Nobody else was signing by then, so he left the league for good and his page said "Retired from the pros".

- **`newPick` (`frontoffice.js`)**: `fillRosters` never cuts a man the summer he is drafted, nor a first-round pick on his rookie deal in his first two
  seasons. The least useful of the others goes. Only if there is nobody else can one of them be cut.
- **Overseas (`college.js`)**: anybody 25 or younger whom nobody signs plays overseas (`st.col.ov`, 60 at most, best and most promising first), drafted or not,
  for up to three summers. `comeBack`: each summer the 12 best at 60+ OVR are free agents again, the others play on over there; then `settle` (gone, 'overseas').
- **Pages**: "Playing overseas", "Went overseas after 2 seasons", OVERSEAS in the draft class. `ar[id].pro[5] = 1` = he went overseas (under 33).
  `wentAbroad` in `collegestory.js` reads older saves too. Seasons played now count every team, not only the last one.
- Players already gone from an older save are not brought back (their ratings were never kept); their pages read right.

Tests: `node tests/rookies-stay.js [seasons] [seed]`.
