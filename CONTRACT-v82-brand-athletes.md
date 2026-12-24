# v82: brands sign players by name (Dec 23, 2026)

Shine, with the BLOXI commercial: "Select two existing players from smaller-market teams within Hardwood and officially
sign them to BLOXI as brand athletes."

- **endorse-src/01-data.js** `ATHLETES`: `{ brand: [{ name, yrs, sig }] }`. Boxi's has Orion Castellanos (Volts; his
  Starboys were already a Boxi's shoe on the wall, but the league start gave him to The Vest), Bogdan Tangitau (Prairie Hollow
  Bison) and Hakim Ozuna (Millstone Golems).
- **endorse-src/025-league.js** `lgAthletes(st, L, news)`: runs once per career (`st.end.lg.ath`). A new career has the
  deals on day one, not as news. An older save gets them the next time the league's deals are read; a player who had no deal
  is reported on Tweeter as a normal signing. A player who already wears another brand moves over with no pay cut.
- After that it is an ordinary deal. `lgNight` and `lgSeason` treat it like any other: it is locked until its last season,
  then extended, beaten or left to run out, and it is dropped when he leaves the league. Nothing re-signs anybody by name.
- To sign another player for a brand: one row in `ATHLETES` (older saves with `ath` set keep what they have).
- **Test**: `node tests/brand-athletes.js` (three seeds, older saves, once only, nine seasons of generated rosters).
- The commercial: `media/bloxi-do-your-thing.mp4`, sources in `media/bloxi-ad-src/`.
