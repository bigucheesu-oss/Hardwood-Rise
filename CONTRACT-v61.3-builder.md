# v61.3: the player builder by height

Shine: "a 6'2 slasher is literally Ja Morant" (dunk should be about 95), "obviously there should still be height rules,
a 5'8 guy shouldn't have a 95 dunk or block", "but they have boosts in other categories".

Builder only (sim.js buildCap). League generation and saved builds are untouched (league verified identical).

- Dunk: down to 6'2" a build keeps the dunk ceiling of a 6'6" frame plus a little guard bounce (5, tapering out
  between 6'4" and 6'6"). Below 6'2" it drops 6 per step of the existing "short" body term.
  6'2" 95 (Football 98), 6'1" 93, 6'0" 90, 5'10" 83, 5'8" 78. Block and the other height rules are unchanged.
- The small man's edge (SHORT_EDGE): handle, steals, three, mid-range and passing reach 99 at or below a reference
  height (handle 6'2", steal 5'10", the rest 6'1"), and fall an inch at a time above it (by at most 3 from the old cap).
  5'8": three, mid, handle, passing and steal all max at 99.
- Speed was already height-led (v61.2): 5'8" 83, 6'2" 78, 6'6" 73.
