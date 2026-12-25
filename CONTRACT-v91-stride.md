# v91 the stride (the drive animation)

Shine: "this little gremlin waddle players do as their driving animation isn't gonna cut it anymore", with a photo of a man
turning the corner: long steps landing under him, body tipped into the curve, ball out wide in the outside hand.

- `sprites.js` `legAt` is one leg going round a real run cycle (land ahead, run over it, push off, knee drives through),
  sized from the player's own legs. `strideP` (from in front / behind) and `strideS` (profile) turn it to the camera.
  `HR.Sprites.stride(look, kit, q, view)`: `ph` step 0..1, `dx`/`dy` way he is going, `lean`, `hand`, `amp`.
- The old posed `drive` and `drivef` frames are gone. Still pictures (magazine covers, tutorials) use the same function.
- The live handle (`handleP`) takes `go`, `dx`, `dy`: standing still he sits in the squat, moving he runs. The step
  (`hd.st`, `p.phase`) carries over, so there is no jump when a dribble move turns into a drive.
- `scene.js` `strideTex` draws `drive`, `drivef` and `dribrun` (not a spin) from the way he is really going. A canvas has
  `near`: how much nearer the camera its lowest foot is, so his feet stay on his shadow.
- `match.js` `_leanTick` sets `p.lean` (turn force, plus a man on his hip). `_outside` sets `p.out`, the hand the ball is
  drawn in: lead side going across, away from the defender going at the rim. Both are drawing only. Nothing the game
  decides reads them, so a seeded game plays out exactly as before.
- Never tuned to a player: everything comes from height, weight, wingspan, speed and direction.
