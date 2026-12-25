# v96: every arena has its own back of house

Shine: "its pretty small, look at 2k ... i should feel like im entering through a back entrance of a stadium, out the parking lot in a
tunnel and then into the main arena area with the boxes and stuff ... and a narrowing tunnel hallway ... dark with a bright glare at the
end of it which is the stadium ... the camera could be top down-ish ... each team should have their own layout based on their city and
team market size." And after: "when i entered i could see the arena just fine when it should be a narrow tunnel with a glare at the end".

## backstage.js (HR.Backstage)

- `plan(team)`: numbers only. Seeded by the team id, its market (`t.fo.market`, else `HR.FO.marketFor`) and its city
  (`HR.Arrival.place(id)`, with word rules for a club nobody has written up). One of five shapes (spine, ell, tee, zed, loop), halls
  7.8 / 9.6 / 11.4 m wide and 3 / 5 / 6 rooms besides the locker room for a small / mid / big market. Works for any generated club.
- `nav(plan, blocks)`: a 0.4 m floor grid. `path`, `dist`, `ok`, `clear`. Staff, the arrows, the cameraman and the tests all use it.
- `build(c, W, plan)`: lot, truck tunnel, halls, dark tunnel, rooms. The lot is an underground garage. Fills `W.start, W.desk, W.stands, W.lock, W.LK, W.cam, W.glare`.
- `W.cam` is every box the camera may not pass through (x0, z0, x1, z1, y0, y1). Anything new that hangs or stands in its way goes in.

## Rules that must keep holding

1. From the lot and the halls the arena is only a glare. `W.glare.set(k, t)`: 1 = white-out, 0 = your eyes have adjusted, and that only
   happens once you are out of the mouth of the tunnel. The bowl is not even drawn before (`W.seen`).
2. The tunnel narrows in steps and gets darker toward the mouth.
3. The camera is high (`EYE` in pregame.js: distance, steepness per kind of space). No wall between it and you: it ducks under
   doorways, goes up over you when your back is to a wall, and comes into a room after you. Nobody is drawn between it and you.
4. No coordinate behind z -46 is ever written down. Ask the plan.

5. You arrive indoors (v97, Shine: "they shouldnt be outdoor parking lots ... indoor underground parking lots ... a tunnel into the main
   arena"). `garageOf`: a low concrete garage, four finishes (`GARAGE`, by club), the only daylight down the ramp. No sky, no town.
6. The cameraman only has the arrival. He stops at the arena end of the tunnel in from the garage and never follows into the halls.

## Tests

`node tests/pregame.js [seasons ahead] [games] [first] [quick]` walks each building on the stick: every room, the tunnel, the floor
gate, the locker, the run-out, three shots and the intro, on four screen sizes. Game n uses host n (even: home, odd: away); 0..59 covers
all 30 buildings. It fails on a wall in the way, a stuck player, a camera behind a wall, or the arena seen from the lot.
