# v60: the post game

Shine: "Theres a tendency on post ups and post fades... add those and a post fade and bigs should post up more obviously" / "hooks and stuff like that are based off of inside scoring attribute".

## Tendencies (tendencies.js, new POST GAME group)
- post (moved here), hook, dropstep, postSpin, faceUp, postFade. All lean on Inside scoring first.
- The mid of each move is the median among players who post up (post 30+): hook 60, dropstep 58, postSpin 25, faceUp 18, postFade 30. post stays at the league median (5).
- fade is now off-the-dribble fadeaways only; spin is drive spins only.

## Post AI (match.js _postAI)
- Move weights start from Inside, then strength (drop step), handle (spin, face-up) and mid-range (fade, face-up), times the tendency.
- Face-up is a move of its own: he turns, then plays like any handler (FACE UP call).
- Bigs back down 1.4-2.5 s (was 0.9-1.7).

## More post-ups
- Post bigs go to the block and seal more often (post 38+, seal chance grows with Inside).
- A big who catches within 5.2 m, or anyone with a man 3+ inches shorter within 6.5 m, may post up on his own.

## Ratings
- Hooks: Inside. Post fades: 0.7 Inside + 0.3 mid. Finishes out of a post move: half layup, half Inside. Both the make chance and the green window use this.

## Results (14 sim games of 16 min, vs v59.2)
- Post-ups 12 -> 27 a game; post shots 17% -> 35% of attempts; post spins 5 -> 29, face-ups 0 -> 15.
- Points 73.4 -> 74.1 a game; players in the lane unchanged (defense 1.64 -> 1.69).
