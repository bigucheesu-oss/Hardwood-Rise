# v117 (Shine): "add a loyalty system to each player"

- **The rating.** `p.loy`, 25 to 99 (`p.loyN` is what he was born with). It comes from his origin (`loy` in origins.js), his college
  loyalty when he was a recruit (`Loyalty.fromCollege`), and a small personal amount from his id and seed. Nothing is drawn from the league's
  random stream, and a player without the field (an older save) gets the same number every time from `Loyalty.of(p)`. Always read it with `of`.
- **Words.** 85+ One-team man, 68+ Loyal, 46+ Open-minded, 34+ Looks around, below that Mercenary.
- **It moves.** A little each summer with years on the team, winning, the GM and the coach (`year`), down when he is traded or asks out.
- **Re-signing.** `stay(p, ctx)` is the share of his price he gives up (or adds) to stay; `tests(p, ctx)` is the chance a disloyal player
  takes his deal to the open market. A real cut, or rival money turned down, is kept as `ct.disc` in percent and gets HOMETOWN DISCOUNT news.
- **Free agency.** `offerUtility` adds ties to his own team, his home state and the ones next door (`homePull`), and a team he spent 3+ years
  with (`p.exT`, `backPull`): COMING HOME, REUNION.
- **Trade requests.** `askOuts` runs once near the deadline and once in the summer review: losing, the GM, the coach, a buried role, or a veteran
  chasing a ring. At most one a team and `ASK_MAX` (4) a window. `p.req = { s, why }`; teams with a request shop him first, and he takes it
  back (STAYING PUT) if the team turns it around or after two seasons.
- **Good players always have a team.** `lateMarket`: a 74+ still unsigned when free agency closes gets a one-year deal somewhere he would play.
- **You.** `st.player.loy` and `loyLog` (last six reasons): re-signing +6, extension +7, a season +2 or +3, a title +3, turning an extension down -2,
  testing the market -3, leaving a team that wanted you -8, asking for a trade -12. High: better offers from your own team and a GM slower to trade you.
- **Screens.** Player card (`pcLoy`), PLAYER > CAREER (`loyaltyCard`), OFFICE expiring list and contracts (WANTS OUT), free agent rows, Commissioner
  editor (loyalty 25 to 99). All of them read `S.loyaltyView(st, id)`.
- **Numbers** (three generated leagues, seven seasons, 74+ with an expiring deal): loyal players stay 95%, middle 88%, mercenaries 79%.
  9 to 19 requests a league, most moved. Discounts average 6 to 7%.
- **Tests** `node tests/loyalty.js` (about a minute).
