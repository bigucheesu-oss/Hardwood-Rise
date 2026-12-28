# v153: retired greats keep their college card

Shine (Dec 28): "For retired players like hall of famers it's not showing their college card on their profile."

- **Profile**: BEFORE THE PROS and HIS COLLEGE YEARS on a Hall of Famer's profile. His record in the Hall never carried the college years; they are in
  the college archive (`st.col.ar`), and `ui.js` `collegeBlock` reads them there. His college page links back with PRO CARD.
- **Kept for good**: `College.honor`, called by `hall.js` on induction, so the archive's clean-up never drops him.
- **Older saves** (`oldPros`, once): a retired pro with honors and no college years on file gets some that fit who he was, like the veterans a new
  league starts with (`past`). No league dice.

Tests: `node tests/hall-college.js [seed] [seasons]`, `node tests/draft-class-ui.js [shots]`.
