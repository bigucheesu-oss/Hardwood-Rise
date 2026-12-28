# v152: VIEW DRAFT, a player's whole draft class

Shine (Dec 28): "when it says 'drafted No. 1' have a view draft button that lets you see their draft class from that year."

- **Button**: VIEW DRAFT under "Drafted No. X" (or "Went undrafted") in HIS PATH on a pro's college page. Retired players on file have it too.
- **Screen** (`collegeui.js` `draftClass`, page `class:season~player`): every pick in order, the team that drafted him, his school, and where he is now
  (OVR and team, free agent, or out of the league and after how many seasons), honors, and the undrafted who are in the pros. Opens at the player you came from.
- **The draft book** (`college.js`, `C.dc[season]`): each class is saved on draft night (`bookDraft`) and never loses anybody. About 3 KB a season.
  `proLeft` adds how his career ended. It rolls no league dice.
- **Older saves** (`openBook`, once): the last draft, everybody still on file, and the picks the transaction log remembers. Classes with gaps say so.
- **One player to a pick** (`oneEach`): the young pros a new league starts with used to share spots (five No. 1 picks in one year). The better player keeps
  the higher spot and the others move down. Picks from drafts that were really held, and yours, never move. Contracts are untouched.

Tests: `node tests/draft-class.js [seed] [seasons]`, `node tests/draft-class-ui.js [shots]`.
