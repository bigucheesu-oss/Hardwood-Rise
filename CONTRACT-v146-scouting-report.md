# v146: the scouting report stays with a drafted player

Shine (Dec 27): "When a player is drafted and it shows before the pros and you can see their college card, keep the scouting report on it."

- **`p.col.rp`**: the report (`CollegeStory.report`) as it read before the draft, saved as text in `college.js` `draftClass`, before the pre-draft gym
  months change anything. It never changes again, through his career and after it. College greats who never turn pro keep theirs too (`keepLegend`).
- **Pros who left college before v146** (older saves, a new league's veterans, `College.past`): `CollegeStory.pastReport` writes one from what is on
  file, once (`C.rp`). His age is taken back out of his athleticism (`Tools.wear`) and IQ (`Tools.iqPar`). It rolls no league dice.
  Players already retired in an older save have no ratings on file, so they get none.
- **Screen**: SCOUTING REPORT, COMING OUT OF COLLEGE, in the same place on the college page (`collegeui.js` `person`).
- About 350 bytes a player.

Tests: `node tests/scout-report.js [seed] [seasons]`, `tests/college-ui.js`.
