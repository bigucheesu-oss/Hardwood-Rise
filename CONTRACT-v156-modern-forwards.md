# v156: modern forwards

Shine (Dec 28): "almost all the good prospects for sf and pf are gritty under 20 ppg scorers who rebound and play good defence and are full all arounders, especially
powerforwards, which is good [...] but basketball now is very positionless, many of these wings in college arent striking me as lebron, tatum, Cooper Flagg type players."
Then: "no need to change the ones in my save alr."

Why: v109's `ALLROUND` pulls every good player toward one picture of his position, and the picture of a power forward was Duncan or Garnett: glass, paint, no handle, no three.
College then read the listed position again (assists, threes, finishing), so even a forward who could pass and shoot didn't get to.

- **How a forward plays** (`sim.js` `FORWARDS`, `forwardStyle`, `roundOut(.., way)`): a new SF or PF recruit is drawn into one of five shapes, each its own `ALLROUND` row:
  `engine` runs the offense at forward size, `scorer` makes shots at all three levels, `twoway` creates and guards, `force` lives at the rim, `skill` (PF) is a big who shoots,
  passes and rebounds. About a third of the PFs and a quarter of the SFs with a star's ceiling stay the classic kind (`CLASSIC`), more among the ordinary ones.
- Only recruits made from now on (`genProspect`). Nobody in a save, the opening league or the official league gets new ratings. OVR, ceilings, Athleticism and IQ work as before.
  There is no tag: after birth he is his 13 ratings.
- **College by skill** (`college.js` `rate`: `out`, `lead`, `own`, forwards only): a forward who handles it plays facing the basket and takes threes, one who can pass runs the offense,
  one who makes his own shot gets more of them. Current college forwards are read the same way, so their numbers can move a little.
- **Who is a big man** (`tools.js` `big`, used by coach.js, tendencies.js, match.js): still centers, 6'10" and up, and 6'8" power forwards, except one up to 6'11" with a real handle (70+)
  that is close to his inside game. He is used as a wing on the court.
- Fixed on the way (`match.js`, older than this version): a passer who lost the ball in his windup could be drawn throwing a ball he did not have.

48 college seasons each, v155 then v156:

| | PPG / RPG / APG | 20+ a game | 4+ assists | 4+ threes tried |
|---|---|---|---|---|
| Top-5 PF | 19.1 / 9.0 / 2.6 then 21.1 / 8.4 / 3.5 | then 62% | | |
| Top-5 SF | 17.9 / 6.2 / 3.1 then 19.6 / 6.2 / 3.7 | 25% then 42% | | |
| Top-20 PF | 16.2 / 8.2 / 2.0 then 17.6 / 7.8 / 2.6 | 17% then 29% | 2% then 18% | 19% then 49% |
| Top-20 SF | 15.8 / 5.6 / 2.7 then 17.0 / 5.8 / 3.3 | 11% then 26% | 8% then 28% | |

Pros 13+ seasons later: 88+ PFs 23.9 / 9.0 / 4.9, 42% of them still paint bigs; 88+ SFs 24.7 / 6.7 / 4.8. As many 90+ players a season as before (11.7, was 11.6).
Test: `node tests/forwards.js [college years] [worlds]`.
