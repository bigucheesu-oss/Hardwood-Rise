# v87: Messages is its own app, and music is a story

- `messages.js` (`HR.Messages`): the Messages app. One list and one conversation screen for everybody with your number, fed by `HR.Love` (women you're seeing) and `HR.Songs` (the studio people). `open(id, { from, done })` plays new answers in one at a time. `loveui.js` keeps Findr, the date book, profiles and the planner, and opens conversations here. `st.msq` orders texts across both sources.
- `songs.js` (`HR.Songs`, no DOM): state in `st.music`. First night, texts, booking the room (`slots`, `book`, `cancel`, `guests`), songs and scoring, streams and money, tapes, the story (`ch` chapter, `cs` idle/asked/go, `cn` first off day it can move). `HR.Days` calls `onDay`, `endDay`, `afterGame`, `invite`, `tonight`, `inviteW`.
- `songtext.js` (`HR.SongText`): every word: topics, hooks, bars, texts, the nine chapters, random offers, reviews, tweets. `{tokens}` are filled by `Songs.names`.
- `beats.js` (`HR.Beats`): the producer's beats and the sung voice, synthesized from a small recipe (style, seed, bpm, root). The player never makes beats or mixes; Laz does (Shine).
- `session.js` (`HR.Session`): the studio night, the laundromat show, the award stage, the tape order, the Songs app and the "it's out" card.
- The old tap-on-the-beat studio activity is gone (`days.js` act, `actscene.js` scene). Saves with it on the invite card turn into the new first night.
- Songs dropped close together share the attention (`busy` in `drop`). Fan and hater effects go through `Days.apply`, so they scale with season length.
- Tests: `node tests/songs.js [seasons] [seeds] [games per season]` on rosters that change every year.
