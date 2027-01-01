# v170: real opponents at the park

Shine: "When you 1v1 someone at the park put their iso rating to 100, when its a role player all they do is stand still and do
like drive ... on your off days below the activities it says ____ players available and its the best players who are also on their
off days and you can challenge them to a 1v1 at the park and based off your fame they can either plan a date later, say yeah and
1v1 you right then, or ghost you. Also your opponent should have a randomized outfit on when at the park ... based off of how much
money they make and good they are and personality for the best."

**How they play** (`match.js` last block, `dribbleai.js` `info.park`). Street games only, never practice or a real game. `parkTn`
puts iso at 100 and lifts the creating tendencies; `_handler` starts a dribble spell right away and moves to another spot between
spells, bigs post up now and then. His ratings still decide what works. Standing still with the ball went from about half of a
role player's possession to about 10%, now and nine seasons on.

**Who is off** (`challenge.js`, `HR.Challenge`). `available(st)`: the league's top 40 by OVR whose teams have no game tonight (off
`Days.gamesToday`), not your team. Nobody's name is in here anywhere.

**What he says.** `odds(st, p)` compares `myName` (fame and fans) with `hisName` (star status, OVR and fans), then hustle,
compassion and your record against him. yes: play now. later: the next off day with nothing of yours on it, kept in
`st.days.pk.plans` as an off-day number (`D.n`), his team kept off that night's slate, shown in the week strip and as that day's
invite. ghost: no answer, and no asking for 2 to 4 off days. One answer a day, seeded. The team you play tomorrow never says yes
tonight. Plans follow a trade, and end with a retirement or the season. Sleep through one and he waited there alone.

**What it is worth** (`settle`, `Days.doAct('chal')`): the bigger his name next to yours, the more fans, fame and XP.

**Clothes** (`HR.Designer.outfit(p, { day, not })`): budget from salary and status, taste from traits plus a seed from his id
(flash, quiet, work, kind, cold), and the better he is the more it is his taste. Same fit all day, another next time, never the
colour of your top. Plain clothes for the men on small deals, Maison Élan and jewelry for the ones who can pay. His own
`look.wear` wins if he has any.

Test: `node tests/park-challenges.js [seed] [seasons ahead]`.
