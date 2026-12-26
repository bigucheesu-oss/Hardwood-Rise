# v119: badges, the Clutch Gene, closeouts, half-court threes

Shine: "add badges, clutch gene, one for contests being less effective on close outs, and more without making composure, compassion and
hustle useless or even intertwined"; "players above a 85 three should have a half court three shot tendency ... when it makes sense".

Rules on ratings for everybody, for as many seasons as you play. No names, no teams.

## Who has what (badges.js, `HR.Badges`)
- 17 badges in four tiers (Bronze, Silver, Gold, Hall of Fame) plus the Clutch Gene. Nothing is stored: a badge is a mix of the ratings
  that feed it (`from`) plus the man's own knack (`KNACK` 13 at the most, fixed by his id), against its bars (`bar`). They come and go
  as he grows and ages. About two a rotation man; stars have eight or more.
- Yours come from your ratings alone. The card on PLAYER > PROFILE shows how many points the next tier is away.
- The gene: 7.5% of generated players are born with it. Yours is proven: 3 game-winners, or 25 clutch baskets at 45% (`player.clu`
  counts the shots under pressure of the games you play, then `player.gene` stays for good).
- Composure, Hustle and Compassion are never read here, and no badge changes them.
- Commissioner editor: BADGES. `p.bdOv` {id: tier}; Auto goes back to the ratings.

## What they do (match.js v119 block)
- Everything goes into `_shotEV`, so the meter, the make chance and the computer's shot choice see the same numbers.
- **A closeout** is measured (`act.clo`, 0 to 1): the man was still running at him when he went up, or was not there yet on the catch.
  Closeout Killer takes away up to half of that contest, Closeout Artist puts up to 0.3 back. A man already set counts in full for both.
- The gene: +4% late in a close game, +3% more on a shot that ties or wins it in the last 24 seconds, and the ball finds him more.
- Composure and Compassion now count in live games as they did in simmed ones (`_bigLift`): 95 against 30 Composure is about 5% late in
  a close game, with or without the gene.
- `USUAL3`, `USUAL2` take the average of all badges back out, so the league shoots what it shot.
- `onEvent('badge', {id, tier, name, who, me})`: the call-out. Yours, the gene, and Gold and up from the others.
- Off at practice and warmups. Pressure is off in the street and at the All-Star Game.

## Simmed games (sim.js)
- `teamBadges`: a team with more badges than its overalls promise is up to half a point better (`edge`), which keeps the standings where
  they were. `teamGene` counts in close ones. The plays you make yourself use your badges (`_badgeOdds`, `_ftOdds`).

## Half-court threes
- Tendency `logo` ("Half-court threes"): 0 for Three 85 and under, 10 and up above it. The ratings decide; the tendency editor and the
  commissioner can set it by hand.
- `_deepLook`: at the end of a quarter whoever has it far out lets it fly (always when it can tie or win, mostly with the tendency, seldom
  without). During play a man with the tendency now and then pulls up near the logo when nobody has picked him up, more when hot, hardly
  ever while protecting a late lead. Computer's shots only: your player's are yours.

## Tests
- `node tests/badges.js who|shots|games|career [league seed] [summers ahead] [games]`, `node tests/badges-ui.js [shots folder]` (Playwright).
