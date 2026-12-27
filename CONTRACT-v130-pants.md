# v130: pants that fit the body

Shine: "alot of the pants give my player crazy bbls" (from behind, on the walk into the arena).

Cause: long pants were legs plus a flat box over the waist (`drawShorts`). The box was 1 px wider than the body on each side, 3 px on a baggy cut, and up
to 6 rows deep, whatever the legs did. With the feet close together it stood out past everything as a shelf. Baggy thighs also started at full width at the
hip, so their round tops showed beside the shirt.

All in sprites.js, for everybody in long pants (you, teammates, staff, fans, refs, suits), front and back:
- `pantsLeg`: a leg starts as wide as the hips allow and gets the width of its cut on the way to the knee. Nothing sticks up beside the waist.
- The seat in `drawShorts`: as wide as the body at the waist, running into the outside edge of the legs below it.
- Baggy pants are still baggy from the thigh down and still stack on the sneaker. The profile view and uniform shorts are unchanged (shorts: pixel-identical).

Test: `tests/pants.js [seasons ahead]` measures the hips on every body of a generated league, three cuts, walking three ways, front and back.
Before: 1,932 of 21,240 pictures stuck out, by up to 5 px. Now none, today and 3 summers on.
