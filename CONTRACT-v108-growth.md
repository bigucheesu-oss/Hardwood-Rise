# v108: IQ is how fast, Athleticism is how much more

Shine: "it should mainly be iq effects how fast they develop and athleticism is how much more until they regress".

- `Tools.learn` (IQ): x0.35 to x2.1 on how much of the gap to his ceiling a player closes each summer, in college and the pros.
  It is *when*, not how much: from 28 on the slow ones catch up (`lateGrowth` in sim.js).
- `Tools.upside` (Athleticism, Build a little): -7 to +7 OVR on the ceiling he came with. Growth no longer stops at 28. It
  goes on, slower, until the year his decline starts.
- `p.potB`: the projection he was drafted with, kept once he outgrows it, so outgrowing it does not raise his ceiling again.
- Everything else (live speed and finishing, turnovers, aging) was cut to about half or less of v107.
- Your own player: `Tools.pace`, up to 25% more XP from IQ (nothing below 55). Never less XP.
- Card text (`Tools.means`) follows age: young players read as growth, 27 and up as what is left, then "Declining".

Checked on 14 generated seasons, four leagues: high IQ draftees reach their projection at 23-24, low IQ at 28-31. The most
athletic third end about 6 OVR above the least athletic third against projection. League average and 85+/90+ counts as before.
