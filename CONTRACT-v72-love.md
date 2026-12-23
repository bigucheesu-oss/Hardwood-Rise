# v72: the dating system, rebuilt

Shine: "her arms and in general just look weird. I want a full revamp, new animations... different body sizes... their own
story line... match with multiple girls and take them on dates... they get upset if you dont take them on a date a certain
date... decide which one you want as your girlfriend and which ones you want to cut off (or keep 👀) and even with a
girlfriend findr should be avaliable".

## Files
- `figure.js`, `figdraw.js` (HR.Fig): how a woman is drawn. Body from height, weight and build; hair, face, outfit by place.
- `dateplaces.js` (HR.Places): 27 places. `dateview.js` (HR.DateView): the date from your eyes, her moves, your hands, a
  second woman walking in, `leave('her' | 'two' | 'both')`.
- `lovetext.js` (HR.LoveText): 12 personalities, each with its own bio, first text, replies, jealousy, break-up, likes.
- `lovearcs.js` (HR.LoveArcs): 23 storylines of three chapters, the shared chapters (first photos, the talk, kids, her
  family, a trip, the rumor), life as a couple, and two scenes where two of them meet.
- `love.js` (HR.Love): state `st.love` v2. `rels` (everyone you see), `main` (your girlfriend), `book` (dates), `th`
  (messages), `ex`. Old v1 saves are converted the first time they load.
- `lovedates.js` (HR.LoveDates): what a date is about and what comes of it. `loveui.js` (HR.LoveUI): the phone (chats, date
  book, Findr), planner, date screen, the decision. `offday.js` only opens them.

## Rules
- Time is counted in off days (`st.days.n`), so everything works in any season.
- Up to 8 women at once. Each takes one date a day at most, and you have a day slot and a night slot.
- Each of them wants to see you by a day. Miss it and she gets short, then angry, then leaves. A booked date you skip is a
  stand-up. Two dates in the same slot is a double booking.
- Others find out from photos, public places and posts. Your girlfriend has a suspicion meter. When it is full she asks,
  and you tell the truth or lie.
- After three dates or more she can ask what you two are. A girlfriend opens the decision: post it or not, and for each of
  the others cut her off or keep her. Some can live with knowing, most leave.
- Findr never closes. Ten new women join each season and unattached ones leave after five.
- `.od-ov.lv` and `.od-ov.dt2` sit at z-index 69, under toasts (70) and dialogs (80).

## Checks
`node tests/love.js [seasons] [seeds]`: three kinds of men over many seasons; no broken text, every chapter reachable, a v1
save converts. Small runs may say a rare event "never happened"; use `8 10`.
