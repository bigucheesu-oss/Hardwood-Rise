# v79: loose balls, tabs at the top, the archetype card

Shine: "in the tutorial when i clicked on a tab it didnt start me at the top of the tab, second the archetype looked
weird ... in the game the ball bounced to where it is as a loose ball and no one went for it".

**A loose ball is somebody's (match.js, end of file).** Before, only defenders within 3.2 m of where a miss came down
went for it (and only for 3 s); the "rebounders go up for it" line in `_ballTick` never ran (`p.crash` is always
false). A long rebound or a swat that carried to the wing sat on the floor until the quarter ended (up to 170 s in
tests). Now `_liveTick` is wrapped: on a `loose` ball `_loosePath()` plays the ball's bounces forward 4 s and
`_looseMeet(p, path)` finds the first place each man can have his hands on it. `m.chase = { id: ballFreeAt, on, by: [p0, p1] }`.
The chase turns on when nobody will be under the ball within 0.3 s of it coming down (`LB_LATE`), or it has been loose
1.6 s. Then the quickest man on each team sprints to his meeting point; the man already going keeps a 0.25 s edge so
they don't swap. A user with a thumb on the stick is never sent (a teammate is). The scrum under the rim is unchanged:
box-outs and the crash tendency still decide ordinary rebounds. Not in street or practice games. A ball run down after
1.2 s reads "runs down the loose ball" / "beats everybody to the loose ball" in the feed; it is still a rebound in the box score.

**Tabs at the top (tour.js).** A chapter scrolls the page to each thing it lights up and used to leave it there (TODAY
ended ~830 px down; SKIP on PLAYER left it at the archetype card). `play()` now remembers every list it scrolls
(`keep`) and puts each back where it was when the chapter ends: a glide on `done`, at once on `skip`/`abort`. `glide`
runs one at a time per list and stops if anything else moves the list (a tab opening).

**The archetype card (arrival-src/10-show.js).** The welcome film's stylesheet (`#ar-css`, left in the page after the
film) had `.ar-top{position:absolute;bottom:9%;flex-direction:column}` for its top-three list. The menus use `.ar-top`
for the header of the archetype, tendencies and origin cards, so after the film those headers dropped onto the card
body. The film's rule is now `.ar-ui>.ar-top`. Same leak, smaller: stores.js `.st-empty` is now `.cy.store .st-empty`
(it restyled the stats tab's "No games yet." box after a shop visit). Script-injected CSS must be scoped to its own root.

Tests: `node tests/loose-ball.js [seasons ahead] [games]` drops balls all over the floor on rosters seasons from now
(picked up within 7 s, a man from each team goes, a teammate goes when the user runs away), then plays whole games (no
ball loose over 6 s, offensive-rebound share 12–30%). 30 games five seasons ahead: 7 balls stuck over 10 s before, 0
after; offensive rebounds 21% → 24%.
