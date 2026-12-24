# v88: different women, different reasons

Shine: dating a second woman was the same thing with more risk. Now what she does for you depends on who she is.

- **Status** (love.js `standing`, `statusOf`): her fame moves inside her job's range by her build. The curviest are usually less known and have less money; one in eight is an exception. `KNOWN` holds the curve. Famous and public pays in fans (`lovedates.js end`), your own fame, brand money every four date nights (girlfriend, fame 50+), and she gets the check (`pays`).
- **Spark** (`sparkOf`): energy and composure in your next game after a late night. Strongest for curvy and plus builds, a little more if she's sure of herself or madly in love. `SPARK` holds the numbers.
- **A late night** (`lateOk`, lovedates `lateStep`): night drive or movie at yours, three dates in, love 68+, not two date nights running with the same woman. Everybody is an adult (her 21+, you 18+). Any other girlfriend gets +9 suspicion.
- **What is shown**: a kiss, then dateview `room` through your eyes (all of her at your window, dressed, dark against the city; the lamp goes out), then `asleep` (her back to you, in a sports bra, under the blanket), then the kitchen with her in regular clothes. Nothing sexual is drawn or written, and it stays that way.
- **The game**: `st.glow = { k: season:phase:week, e, c, n }`, read by sim.js GameSession for that one game. Energy starts higher, composure is raised for the session only (`player.traits` is never touched), and match.js gives a little more green and quicker legs.

Test: `node tests/late-nights.js`
