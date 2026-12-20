# v61.4: a few real high-flyer guards

Shine: "Change it accordingly, don't make the whole league bouncy now, this is just a realistic revamp".

- sim.js applyHighFlyers: the league keeps the height rule for dunk, except the five or six most athletic slasher guards
  (PG/SG, 6'1"+, speed 80+, layup 82+, dunk 65+ already, flavour slasher/ankles/bucket/iso/two-way/highwire), ranked by
  speed, layup, dunk and wingspan. Tiers 94, 94, 89, 89, 85, 85, capped by the builder's dunk ceiling for the frame.
  Only Dunk moves (fitBudget trims elsewhere if the attribute total passes 1,040). No dice: the league is otherwise
  identical. Runs at the end of makeLeague and once on older saves (st.hfModel = 1).
  Starting league: Whitfield 74->94, Blaze 88->93, Desai 74->89, Sterling 75->89, Dorsey 69->85 (OVR +0/+1).
- match.js _guardDunk: under 6'8" the AI's dunk-or-lay-it-in choice at the end of a drive is capped by the dunk rating,
  height and a head of steam, so guards lay most half-court drives in. _pickFin: guards' poster chance x0.8 and the
  height-mismatch term reaches -0.25.
- Sims: Whitfield ~45% dunks at the rim, about one poster every game or two; posters league-wide ~1.6 a game.
